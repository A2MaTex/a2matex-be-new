# Phase 1 — Contracts: bề mặt HTTP

**Feature**: `001-auth-invite-only` | **Spec**: [spec.md](../spec.md)

Mọi đường dẫn đều đứng sau tiền tố API của hệ thống. Tài liệu này mô tả **hình dạng và mã
trạng thái**; nội dung chi tiết của từng trường thuộc về `tasks.md`.

## Quy ước chung

| Khía cạnh | Quy ước |
| --- | --- |
| Xác thực | Mặc định mọi route **đều cần** access token. Route công khai phải đánh dấu rõ ràng |
| Quyền | Mọi route không công khai cần một bản ghi quyền tương ứng, seed trong cùng PR (FR-040) |
| Nhận token | Access token từ header `Authorization: Bearer` hoặc cookie; refresh token từ body hoặc cookie (FR-024) |
| Trả token | Đăng nhập/làm mới vừa trả token trong body vừa đặt cookie |
| Lỗi xác thực dữ liệu | `422` kèm danh sách `{ message, path }` |

## Mã trạng thái theo tình huống

| Tình huống | Mã | Ghi chú |
| --- | --- | --- |
| Thiếu/sai access token | `401` | |
| Có token nhưng không đủ quyền | `403` | |
| Tài khoản bị khoá, **đã** chứng minh quyền sở hữu | `403` | FR-008a |
| Sai mật khẩu, email không tồn tại, hoặc bị khoá nhưng **chưa** chứng minh quyền sở hữu | `422` | Cùng một thân phản hồi — FR-008, FR-008a |
| Email chưa được cấp quyền, ở cửa social | `422` | Thông báo riêng, có chủ đích — FR-014 |
| Trùng email/username khi tạo tài khoản | `422` | `path` chỉ đúng trường trùng — FR-004 |
| Nhà cung cấp lỗi, treo, hoặc chưa cấu hình | `503` | FR-017 |
| Vượt giới hạn chống dò | `429` | Thân phản hồi không tiết lộ thêm — FR-059 |

---

## Nhóm công khai — `/auth`

| Method | Đường dẫn | Mục đích | Yêu cầu |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Đăng nhập bằng email + mật khẩu | FR-006 → FR-009 |
| `POST` | `/auth/google` | Đăng nhập bằng mã uỷ quyền Google | FR-010 → FR-017 |
| `POST` | `/auth/github` | Đăng nhập bằng mã uỷ quyền GitHub | FR-010 → FR-017 |
| `POST` | `/auth/refresh-token` | Đổi refresh token lấy cặp token mới | FR-022, FR-051 |
| `POST` | `/auth/otp` | Xin mã OTP đặt lại mật khẩu | FR-026 → FR-027, FR-054 |
| `POST` | `/auth/forgot-password` | Đặt lại mật khẩu bằng OTP | FR-026, FR-053, FR-056 |

**`POST /auth/login`** — body: `email`, `password`. Trả cặp token.
Thứ tự kiểm bắt buộc: **so khớp mật khẩu trước**, rồi mới xét trạng thái tài khoản (research R6).

**`POST /auth/google` | `/auth/github`** — body: `code`, `redirectUri`. Trả cặp token.
Thứ tự từ chối cố định theo FR-060: bị khoá → không có vai trò hoạt động → chưa được cấp quyền.

**`POST /auth/otp`** — body: `email`. **Luôn** trả `200` với cùng một thân phản hồi, bất kể
email có tồn tại, đã bị khoá, hay chưa được cấp quyền (FR-027, FR-054).

---

## Nhóm cần đăng nhập — `/auth`

| Method | Đường dẫn | Mục đích | Yêu cầu |
| --- | --- | --- | --- |
| `POST` | `/auth/logout` | Đăng xuất — **khỏi mọi nơi** | FR-023, FR-031 |
| `PUT` | `/auth/password` | Tự đổi mật khẩu | FR-025, FR-052, FR-053 |

**`PUT /auth/password`** — body: mật khẩu hiện tại + mật khẩu mới. Phiên hiện tại **được giữ**
(FR-053).

---

## Nhóm quản trị — `/admin/users`

Tất cả đều cần vai trò `ADMIN` và bị giới hạn trong Organization của admin đang thao tác
(FR-047).

| Method | Đường dẫn | Mục đích | Yêu cầu |
| --- | --- | --- | --- |
| `POST` | `/admin/users` | Cấp quyền truy cập cho một email | FR-002, FR-003, FR-004 |
| `GET` | `/admin/users` | Danh sách, phân trang, lọc, tìm kiếm | FR-036 |
| `GET` | `/admin/users/:userId` | Chi tiết, gồm vai trò và liên kết nhà cung cấp | FR-037 |
| `PUT` | `/admin/users/:userId/status` | Thu hồi / khôi phục quyền | FR-030 → FR-035 |
| `PUT` | `/admin/users/:userId/role` | Đổi vai trò hệ thống | FR-038, FR-050 |
| `PUT` | `/admin/users/:userId/password` | Đặt lại mật khẩu hộ | FR-028, FR-053 |

**`POST /admin/users`** — body: `email`, `username`, `fullName`, `password` (tạm).
Không gửi email nào (FR-005).

**`GET /admin/users`** — query: phân trang, lọc theo trạng thái, từ khoá tìm theo
email/username/họ tên. Mỗi dòng trả: email, username, họ tên, vai trò, trạng thái, thời điểm
tạo (Story 6 kb.1). Trạng thái *chưa-đăng-nhập* chính là cách admin biết ai chưa từng vào
(SC-007).

**`PUT /admin/users/:userId/status`** — thu hồi phải đồng thời: vô hiệu hoá **toàn bộ** refresh
token, đánh dấu phiên không hoạt động, và tiêu huỷ mọi OTP đang chờ (FR-031, FR-055).
Từ chối khi admin tự thu hồi mình, hoặc khi Organization sẽ không còn admin hoạt động (FR-035).

**`PUT /admin/users/:userId/role`** — thao tác **thay thế**, không thêm vào (FR-050). Từ chối
nếu hạ vai trò làm Organization hết admin (FR-035).

---

## Những gì KHÔNG có trong bề mặt này

Nêu ra vì sự vắng mặt của chúng là một yêu cầu, không phải thiếu sót:

- **Không có `POST /auth/register`** hay bất kỳ đường nào tự tạo tài khoản (FR-001, SC-002).
- **Không có endpoint xoá tài khoản** — admin chỉ khoá và khôi phục.
- **Không có endpoint tạo/sửa Organization** — dòng khởi đầu do seed tạo.
- **Không có endpoint huỷ liên kết Google/GitHub**.
- **Không có endpoint đổi email**.
- **Không có endpoint quản lý thiết bị/phiên** — bất khả thi với mô hình một-phiên-dùng-chung.
