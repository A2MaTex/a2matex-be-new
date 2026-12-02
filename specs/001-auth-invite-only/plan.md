# Implementation Plan: Xác thực theo lời mời (Invite-only Authentication)

**Branch**: `001-auth-invite-only` *(chưa tạo — hiện ở `chore/base-from-a2matex-be`)* | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-auth-invite-only/spec.md`

## Summary

Dựng module xác thực đầu tiên cho repo nền: **không có đăng ký công khai**, admin cấp tài
khoản theo email, người dùng vào bằng một trong ba cửa (email/mật khẩu, Google, GitHub), hai
vai trò hệ thống `ADMIN`/`TESTER`, và Organization là thực thể dữ liệu thật để chuẩn bị cho
nhiều tổ chức.

**Cách tiếp cận**: mang phần auth của `a2matex-be` sang rồi **đảo ngược một nhánh quyết định**.
Luồng social login bên đó, khi gặp một email chưa có tài khoản, sẽ *tạo tài khoản mới*; còn
khi email đã có tài khoản thì *gắn liên kết vào tài khoản sẵn có*. Nhánh thứ hai **chính là**
cơ chế thực thi invite-only. Vậy nên: giữ nhánh gắn-liên-kết, **xoá** nhánh tạo-tài-khoản và
thay bằng từ chối. Việc này loại bỏ luôn bộ sinh username tự động, vòng thử lại khi trùng
username, và nhánh xử lý "tài khoản không có mật khẩu" — khoảng 150 dòng phức tạp nhất của
service nguồn.

Phần việc thật sự mới nằm ở bốn chỗ, đều đã xác minh là **không port được**: tầng Organization,
chống dò, vô hiệu hoá phiên hàng loạt, và đảo thứ tự kiểm ở cửa đăng nhập.

## Technical Context

**Language/Version**: TypeScript (ESM, `moduleResolution: nodenext`), chạy bằng Node với tsx ở
môi trường phát triển và mã đã biên dịch ở production

**Primary Dependencies**: NestJS 11 · Prisma 7 + adapter PostgreSQL · Zod 4 + nestjs-zod ·
`@nestjs/jwt` · bcrypt · Redis · Resend (email) — **không thêm phụ thuộc mới nào** (xem
research R2, R7)

**Storage**: PostgreSQL. Redis cho cache quyền-theo-vai-trò và trạng thái chống dò

**Testing**: Vitest — kiểm thử đơn vị (`*.spec.ts`) và đầu-cuối (`*.e2e-spec.ts`) chạy bằng hai
cấu hình riêng; supertest cho tầng HTTP

**Target Platform**: Linux server trong container; production hiện chạy **một instance API**
trên một VM, sau reverse proxy

**Project Type**: dịch vụ web (REST API) — chỉ backend, frontend nằm ngoài repo

**Performance Goals**: danh sách tài khoản <2s ở quy mô 1.000 tài khoản (SC-013) · đăng nhập
mật khẩu <2s, social <5s (SC-014) · thu hồi quyền có hiệu lực <5s (SC-015)

**Constraints**: Nguyên tắc VI cấm thêm phụ thuộc khi hạ tầng sẵn có đã đáp ứng · mọi route mới
phải có bản ghi quyền trong cùng PR (Nguyên tắc II) · mọi thay đổi schema phải kèm migration
trong cùng PR (Nguyên tắc III) · thư viện ngày tháng mà service nguồn dùng **không có** trong
repo này

**Scale/Scope**: một Organization hoạt động, hàng chục đến hàng trăm tài khoản, đo hiệu năng ở
mức 1.000 để lấy dư địa · 14 endpoint · 64 yêu cầu chức năng

## Constitution Check

*GATE: phải đạt trước Phase 0. Kiểm lại sau Phase 1.*

| Nguyên tắc | Yêu cầu | Trạng thái | Bằng chứng |
| --- | --- | --- | --- |
| **I — Ranh giới xác thực bằng Zod** | Mọi dữ liệu ngoài vào đều qua schema; app từ chối khởi động nếu cấu hình sai | ✅ Đạt | FR-042 bắt buộc; quickstart có hẳn một phép thử khởi động-phải-thất-bại |
| **II — Route nào, Permission nấy** | Route mới có bản ghi quyền trong cùng PR; xoá cache sau khi seed | ✅ Đạt | FR-040; là bước bắt buộc trong trình tự ở `quickstart.md` và trong Phase 2 dưới đây |
| **III — Migration đi trước** | Thay đổi schema kèm migration, áp dụng sạch trên database rỗng | ✅ Đạt | FR-041; `data-model.md` gom **toàn bộ** thay đổi vào một migration, có nêu thứ tự câu lệnh |
| **IV — Cổng chất lượng** | lint + test + build xanh trước khi build image | ✅ Đạt | Không có gì trong feature này cần bỏ qua cổng nào |
| **V — Quyết định rõ ràng** | Lựa chọn chưa chốt phải hỏi, không tự quyết | ✅ Đạt | 15 quyết định do chủ repo chốt qua 4 vòng hỏi; spec không còn marker nào |
| **VI — Đơn giản / YAGNI** | Không trừu tượng hoá sớm, không thêm phụ thuộc cho nhu cầu giả định | ⚠️ **Có ngoại lệ** | Xem Complexity Tracking |

**Kiểm lại sau Phase 1**: không phát sinh vi phạm mới. Thiết kế ở Phase 1 **giảm** độ phức tạp
so với mã nguồn: xoá bộ sinh username, xoá vòng thử lại khi trùng, xoá nhánh tài-khoản-không-
mật-khẩu. Hai bổ sung duy nhất vào tầng dùng chung — một method tăng nguyên tử trên cache và
thao tác xoá refresh token hàng loạt — đều là thao tác cụ thể có người dùng ngay, không phải
lớp trừu tượng dự phòng.

## Project Structure

### Documentation (this feature)

```text
specs/001-auth-invite-only/
├── spec.md               # Đặc tả (đã xong, đã qua 2 vòng rà đối địch)
├── plan.md               # Tài liệu này
├── research.md           # Phase 0 — 10 quyết định kỹ thuật
├── data-model.md         # Phase 1 — thay đổi schema, trạng thái, bất biến
├── quickstart.md         # Phase 1 — hướng dẫn chạy và kiểm chứng
├── contracts/
│   └── README.md         # Phase 1 — 14 endpoint, mã trạng thái
├── checklists/
│   └── requirements.md   # Kết quả validation + 17 điểm hở đã đóng
└── tasks.md              # Phase 2 — do /speckit-tasks sinh, KHÔNG thuộc lệnh này
```

### Source Code (repository root)

Repo nền chưa có `src/routes/` — đây là feature module đầu tiên. Cấu trúc theo đúng quy ước đã
ghi trong README của repo:

```text
src/
├── routes/
│   ├── auth/                 # MỚI — ba cửa đăng nhập, phiên, mật khẩu
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.repo.ts
│   │   ├── auth.model.ts     # schema Zod
│   │   ├── auth.dto.ts
│   │   ├── auth.error.ts
│   │   └── oauth/            # client Google/GitHub, chuẩn hoá danh tính
│   └── user/                 # MỚI — quản trị tài khoản, tiền tố route `admin/users`
│       └── (cùng bộ tệp)
├── entities/
│   ├── organization.model.ts # MỚI
│   ├── user-identity.model.ts# MỚI — bảng đã có trong schema, tệp thì chưa
│   └── (các tệp sẵn có)
├── shared/                   # SỬA — xem bảng dưới
└── seed/                     # SỬA — tạo Organization + đổi tên vai trò
prisma/
└── migrations/               # MỘT migration cho toàn bộ thay đổi
```

**Structure Decision**: một dịch vụ, hai module route. Tách module quản trị khỏi `auth` vì hai
bên khác nhau cả về người dùng lẫn mô hình quyền — `auth` phần lớn công khai và không trạng
thái, quản trị thì mọi route đều cần vai trò `ADMIN` và neo theo Organization. Gộp chung sẽ
tạo một module mà quá nửa số route cần quyền hoàn toàn khác phần còn lại.

Thư mục đặt tên `user/` còn tiền tố route là `admin/users`, theo đúng cách `a2matex-be` đã làm.
Hai điểm về script seed quyền, đã kiểm trên mã nguồn, cần biết trước khi làm bước 8:

- **Tên module quyền lấy từ đường dẫn, không phải tên thư mục.** Script cắt đoạn đầu tiên của
  đường dẫn sau tiền tố API, nên nhóm quản trị seed vào module `ADMIN`. Đổi tên thư mục không
  ảnh hưởng gì tới dữ liệu quyền.
- **Script không phân biệt route công khai.** Nó chỉ quét decorator `@Controller` và các
  decorator HTTP method, nên sáu route công khai ở nhóm `/auth` **vẫn** được sinh bản ghi
  quyền. Chúng vô hại: route đánh dấu công khai được guard cho qua trước khi tới bước kiểm
  quyền, nên bản ghi đó không bao giờ được tra tới. Đừng tưởng là lỗi rồi đi "sửa".

### Thay đổi ở tầng dùng chung

| Vị trí | Thay đổi | Vì sao |
| --- | --- | --- |
| Hằng số vai trò | `CUSTOMER` → `TESTER` | Research R10 |
| Repository vai trò dùng chung | Đổi tên hàm lấy vai trò mặc định | Cùng lý do |
| Repository tài khoản dùng chung | Đổi tên hàm kiểm "khách hàng hoạt động"; thống nhất một-vai-trò-mỗi-người | FR-050 + điểm không nhất quán đã ghi trong Giả định |
| Interface cache + cài đặt Redis | Thêm phép tăng nguyên tử có TTL | Research R2 |
| Guard access token | Nạp thêm `organizationId`; chặn làm mới phiên đã chết | Research R4, R5 |
| Schema cấu hình | Thêm biến cho social login và chống dò, kèm kiểm tra chéo | FR-042 |
| Seed | Tạo Organization khởi đầu trước khi tạo admin | `data-model.md` |

## Complexity Tracking

| Vi phạm | Vì sao cần | Phương án đơn giản hơn bị loại vì |
| --- | --- | --- |
| **Dựng tầng Organization khi chỉ có một tổ chức** (Nguyên tắc VI — trừu tượng hoá cho nhu cầu chưa tới) | Chủ repo chốt "hiện tại một, nhưng thiết kế sẵn cho nhiều" | Tính duy nhất của email/username/liên kết nhà cung cấp đều phải neo theo Organization. Thêm cột vào bảng còn rỗng là miễn phí; thêm cột **duy nhất** vào bảng đã có dữ liệu thật thì phải quyết định giá trị cho từng dòng cũ và chạy migration trên dữ liệu production. Đánh đổi được giới hạn có chủ đích: **chỉ** dựng tầng dữ liệu, **không** xây chọn-Organization-khi-đăng-nhập hay tên miền phụ (FR-046) |
| **Spec mang chi tiết tầng triển khai** (template spec-kit yêu cầu trung lập công nghệ) | Nguyên tắc I, II, III của constitution bắt buộc những chi tiết đó phải có trong spec | Đã ghi đầy đủ ở Ghi chú 1 của `checklists/requirements.md`, kèm phương án đưa chúng sang plan nếu chủ repo muốn spec trung lập tuyệt đối — khi đó constitution phải sửa song song |
| **Mô hình một-phiên-dùng-chung** (hành vi gây bất ngờ cho người dùng) | Chủ repo chốt giữ nguyên hành vi kế thừa sau khi được nêu rõ hệ quả | Phiên độc lập theo thiết bị đòi sửa mô hình dữ liệu phiên. Đánh đổi đã ghi trong Giả định của spec, và hệ quả "không làm được màn hình quản lý thiết bị" đã đưa vào Out of Scope |

## Thứ tự triển khai

`/speckit-tasks` sẽ chia nhỏ; đây là **ràng buộc thứ tự** mà việc chia nhỏ phải tôn trọng.

```
1. Migration + entity + seed          ← mọi thứ khác phụ thuộc bước này
   └─ Organization, cột organizationId, index trên biểu thức,
      VerificationCode (org + bộ đếm), UserIdentity (org),
      đổi tên vai trò, seed tạo Organization

2. Bổ sung tầng dùng chung            ← song song được sau bước 1
   ├─ phép tăng nguyên tử trên cache          (cần cho bước 4)
   ├─ organizationId trong guard              (cần cho bước 5)
   ├─ xoá refresh token hàng loạt             (cần cho bước 3, 5)
   └─ biến cấu hình + kiểm tra chéo

3. Module auth — cửa mật khẩu và phiên  ← lát cắt dùng được nhỏ nhất
   └─ đăng nhập (đảo thứ tự kiểm), làm mới (chặn phiên chết),
      đăng xuất, đổi mật khẩu

4. Chống dò                            ← bọc quanh bước 3 và 6
   └─ bộ đếm OTP trong database, làm chậm theo email+IP,
      giới hạn tần suất gửi OTP

5. Module quản trị tài khoản            ← cần bước 1, 2
   └─ tạo, danh sách, chi tiết, trạng thái, vai trò, đặt lại mật khẩu

6. Mật khẩu qua OTP                    ← cần bước 1, 4
   └─ xin mã, đặt lại, tiêu huỷ mã khi thu hồi/đặt lại

7. Cửa Google/GitHub                   ← cần bước 1, 2, 3
   └─ mang client sang, bỏ nhánh tạo tài khoản, thứ tự từ chối FR-060

8. Seed quyền + xoá cache              ← SAU CÙNG, sau khi mọi route đã tồn tại
```

**Bước 8 không được làm sớm**: script seed quyền quét các route đang khai báo trong mã nguồn.
Chạy trước khi route tồn tại thì route đó không có bản ghi quyền và guard trả `403` cho tất cả
mọi người, kể cả admin (Nguyên tắc II).

**Vì sao bước 3 trước bước 7**: bước 1+2+3+5 đã là một sản phẩm dùng được — admin cấp quyền,
người dùng vào bằng mật khẩu. Đúng thứ tự ưu tiên P1 của spec, và Google/GitHub là tiện lợi
thêm chứ không chặn việc dùng hệ thống.

## Rủi ro đã biết

| Rủi ro | Dấu hiệu | Giảm thiểu |
| --- | --- | --- |
| Quên xoá cache quyền sau khi seed | Mọi route mới trả `403`, kể cả admin | Bước 8 gộp seed và xoá cache thành một thao tác; đã ghi trong `quickstart.md`. Lỗi này **đã từng xảy ra thật**, constitution có dẫn chứng |
| Index trên biểu thức bị bỏ sót vì Prisma không khai báo được | Hai tài khoản cùng email được tạo khi có hai request song song | Viết tay SQL trong migration (research R1) + một bài kiểm thử đầu-cuối chạy hai yêu cầu đồng thời |
| Đảo thứ tự kiểm ở cửa đăng nhập làm hỏng kịch bản cũ | Người bị khoá nhận thông báo chung chung khi gõ sai mật khẩu | Đây là **hành vi mong muốn** (FR-008a); Story 4 kb.3 và kb.4 đã tách để phản ánh đúng |
| Đổi tên vai trò làm lệch mã nguồn và dữ liệu | Tra cứu vai trò mặc định thất bại ngay khi khởi động | Migration cập nhật dòng dữ liệu trong cùng PR với việc đổi hằng số (research R10) |
