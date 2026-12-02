# Phase 1 — Data Model: Xác thực theo lời mời

**Feature**: `001-auth-invite-only` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

Toàn bộ thay đổi dưới đây nằm trong **một migration duy nhất** (Nguyên tắc III). Thứ tự các
câu lệnh trong file quan trọng: tạo bảng `Organization` → thêm cột `organizationId` → điền dữ
liệu cho dòng sẵn có → đặt ràng buộc `NOT NULL` → tạo index.

---

## Tổng quan thay đổi

| Bảng | Thay đổi | Yêu cầu |
| --- | --- | --- |
| `Organization` | **Bảng mới** | FR-043 |
| `User` | Thêm `organizationId`; thêm 2 unique index trên biểu thức | FR-043, FR-044, FR-004, FR-007 |
| `VerificationCode` | Thêm `organizationId`, thêm bộ đếm số lần nhập sai; đổi khoá duy nhất | FR-056, R9 |
| `UserIdentity` | Đưa khoá duy nhất `(provider, providerUserId)` về phạm vi Organization | FR-045 |
| `Role` | Đổi dữ liệu `CUSTOMER` → `TESTER` | R10 |
| `Device`, `RefreshToken`, `Profile`, `Permission`, `RolePermission`, `UserRole` | **Không đổi cấu trúc** | — |

---

## Organization (mới)

Tổ chức sở hữu tài khoản và toàn bộ tài sản kiểm thử về sau.

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | UUID | khoá chính |
| `name` | chuỗi ≤255 | tên hiển thị, script seed lấy từ biến môi trường |
| `slug` | chuỗi ≤100, **duy nhất** | định danh ổn định, dành cho cơ chế chọn Organization sau này (tên miền phụ) — chưa dùng trong feature này |
| `status` | `ACTIVE` \| `INACTIVE` | mặc định `ACTIVE` |
| `createdAt`, `updatedAt`, `deletedAt` | mốc thời gian | theo đúng quy ước các bảng khác |

**Bất biến**: feature này giả định đúng **một** dòng `ACTIVE`. Nếu có nhiều hơn, luồng đăng
nhập phải thất bại rõ ràng chứ không tự chọn (FR-046a).

**Vì sao có `slug` dù chưa dùng**: thêm một cột vào bảng rỗng là miễn phí; thêm một cột
**duy nhất** vào bảng đã có dữ liệu thật thì phải quyết định giá trị cho từng dòng cũ. Đây
đúng loại "đắt nếu sửa sau" mà mục Giả định của spec nói tới.

---

## User (sửa)

| Trường | Thay đổi |
| --- | --- |
| `organizationId` | **thêm**, UUID, `NOT NULL`, khoá ngoại tới `Organization` |
| `email`, `username`, `password`, `status` | giữ nguyên kiểu |

**Index thay thế cho ràng buộc duy nhất** (viết tay trong migration — xem research R1):

```sql
CREATE UNIQUE INDEX "User_organizationId_email_idx"
  ON "User" ("organizationId", lower(email))    WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "User_organizationId_username_idx"
  ON "User" ("organizationId", lower(username)) WHERE "deletedAt" IS NULL;
```

Cả hai đều dùng `lower(...)` — FR-004 yêu cầu email **và** username đều không phân biệt hoa
thường. Mệnh đề `WHERE` giữ cho bản ghi đã xoá mềm không chiếm chỗ.

### Trạng thái tài khoản

```
         admin tạo
             │
             ▼
      ┌─────────────┐   đăng nhập thành công lần đầu    ┌────────┐
      │  INACTIVE   │ ────────────────────────────────▶ │ ACTIVE │
      │ chưa đăng   │              (FR-009)             └────────┘
      │ nhập lần nào│                                    │     ▲
      └─────────────┘                                    │     │
             │                                 admin thu │     │ admin
             │        admin thu hồi (FR-030)   hồi       │     │ khôi phục
             └──────────────────┐              (FR-030)  │     │ (FR-034)
                                ▼                        ▼     │
                           ┌──────────┐ ◀────────────────┘     │
                           │  BANNED  │ ───────────────────────┘
                           └──────────┘
```

**Lưu ý về một chiều mất thông tin**: khôi phục luôn trả về `ACTIVE`, kể cả khi trước khi bị
khoá tài khoản đang ở `INACTIVE`. Đã ghi nhận trong mục Giả định của spec — "chưa từng đăng
nhập" không sống sót qua một lần khoá.

---

## VerificationCode (sửa)

| Trường | Thay đổi |
| --- | --- |
| `organizationId` | **thêm**, UUID, `NOT NULL`, khoá ngoại tới `Organization` |
| `failedAttempts` | **thêm**, số nguyên, mặc định `0` |
| khoá duy nhất | `(email, type)` → **`(organizationId, email, type)`**, vẫn lọc `deletedAt IS NULL` |

**Vì sao bộ đếm nằm ở đây chứ không trên Redis**: xem research R3 — bộ đếm phải sống và chết
cùng mã, và việc tiêu huỷ mã khi vượt ngưỡng phải nguyên tử với việc đếm.

**Vì sao đổi khoá**: phép tạo mã là ghi-đè theo đúng cặp khoá duy nhất. Giữ khoá cũ thì hai
tài khoản khác Organization dùng chung một địa chỉ email sẽ **ghi đè mã của nhau** — phá
SC-009.

---

## UserIdentity (sửa)

Bảng giữ **hai** ràng buộc duy nhất, dễ nhầm làm một:

| Ràng buộc | Ý nghĩa | Thay đổi |
| --- | --- | --- |
| `(userId, provider)` | một tài khoản chỉ giữ một liên kết cho mỗi nhà cung cấp — bảo đảm Story 3 kb.6 | **giữ nguyên** |
| `(provider, providerUserId)` | một tài khoản nhà cung cấp chỉ trỏ tới một tài khoản hệ thống | **đưa về phạm vi Organization** (FR-045) |

Vì `UserIdentity` không mang `organizationId` trực tiếp mà đi qua tài khoản, có hai cách:
thêm cột `organizationId` dư thừa vào bảng này, hoặc để ràng buộc ở tầng ứng dụng. **Chọn
thêm cột** — ràng buộc duy nhất là thứ phải do cơ sở dữ liệu giữ, vì chính nó là cái tuần tự
hoá hai lần đăng nhập social chạy song song (mục Edge Cases). Ràng buộc ở tầng ứng dụng không
làm được việc đó.

---

## Role (sửa dữ liệu, không sửa cấu trúc)

Vai trò `CUSTOMER` đổi tên thành `TESTER`. Đây là **dữ liệu**, không phải enum — tên vai trò
là chuỗi được tra cứu theo tên, nên migration phải cập nhật dòng dữ liệu, không chỉ sửa hằng
số trong mã nguồn (research R10).

Sau migration, bảng vai trò có đúng hai dòng: `ADMIN`, `TESTER`.

---

## Bất biến xuyên bảng

| # | Bất biến | Giữ bởi | Yêu cầu |
| --- | --- | --- | --- |
| 1 | Mỗi tài khoản thuộc đúng một Organization | `NOT NULL` + khoá ngoại | FR-043 |
| 2 | Email và username duy nhất trong một Organization, không phân biệt hoa thường | 2 unique index trên biểu thức | FR-004, FR-044 |
| 3 | Mỗi tài khoản có **đúng một** vai trò hệ thống | **tầng ứng dụng** — không có ràng buộc dữ liệu nào ép được; dữ liệu lệch phải xử lý theo FR-050 | FR-050 |
| 4 | Mỗi tài khoản có **đúng một** bản ghi phiên | tầng ứng dụng, kế thừa hành vi cũ | FR-023 |
| 5 | Mọi tài khoản đều có mật khẩu | **tầng ứng dụng** — cột vẫn cho phép rỗng, xem Giả định | FR-029 |
| 6 | Organization luôn còn ít nhất một admin hoạt động | tầng ứng dụng, kiểm trước khi thu hồi/hạ vai trò | FR-035 |

Ba bất biến chỉ được giữ ở tầng ứng dụng (số 3, 5, 6) là nợ kỹ thuật **có ý thức**, không
phải sơ suất: ép chúng ở tầng dữ liệu cần trigger hoặc ràng buộc kiểm tra phức tạp, mà cả ba
đều chỉ bị vi phạm qua đúng một đường ghi do chính feature này kiểm soát.

---

## Dữ liệu khởi tạo (seed)

Script seed hiện **không biết gì về Organization** nhưng bất biến số 1 bắt mọi tài khoản phải
có. Thứ tự bắt buộc:

1. Tạo Organization khởi đầu (tên và slug lấy từ biến môi trường, có giá trị mặc định).
2. Tạo hai vai trò `ADMIN`, `TESTER`.
3. Tạo admin đầu tiên, gắn vào Organization ở bước 1 và vai trò `ADMIN`.
4. Seed quyền cho các route mới, rồi **xoá cache quyền-theo-vai-trò** (Nguyên tắc II).

Thiếu bước 1 thì seed hỏng ngay lần chạy đầu trên database rỗng.
