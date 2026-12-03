# Phase 1 — Quickstart: chạy và kiểm chứng

**Feature**: `001-auth-invite-only` | **Spec**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/README.md)

Tài liệu này mô tả **cách chạy và cách xác nhận feature hoạt động**. Nội dung từng bài kiểm
thử thuộc về `tasks.md`.

---

## Chuẩn bị

Ngoài các biến môi trường sẵn có, feature này cần thêm:

| Biến | Dùng cho | Bắt buộc? |
| --- | --- | --- |
| Tên và slug Organization khởi đầu | Script seed | Không — có giá trị mặc định |
| Client id/secret của Google | Cửa đăng nhập Google | Không — thiếu thì cửa đó trả `503` |
| Client id/secret của GitHub | Cửa đăng nhập GitHub | Không — thiếu thì cửa đó trả `503` |
| Danh sách địa chỉ chuyển hướng cho phép | Cả hai cửa social | **Có**, nếu đã khai client id/secret |
| Thời hạn chờ gọi nhà cung cấp | Cả hai cửa social | Không — có mặc định |
| Ngưỡng và cửa sổ chống dò | FR-056 → FR-058 | Không — có mặc định |

Theo Nguyên tắc I, app **phải từ chối khởi động** khi cấu hình mâu thuẫn — khai client id mà
thiếu secret, hoặc bật social login mà danh sách địa chỉ chuyển hướng rỗng (FR-042). Đây là
một trong các bài kiểm chứng ở dưới.

## Khởi động

Theo đúng quy trình sẵn có của repo: dựng hạ tầng bằng docker compose, sinh client cơ sở dữ
liệu, **áp dụng migration trước khi chạy app** (Nguyên tắc III), seed vai trò rồi seed quyền,
sau đó chạy API.

> Thứ tự `migrate` → `seed:roles` → `seed:permissions` → `start` là bắt buộc, không phải thói
> quen: seed vai trò cần bảng đã tồn tại, seed quyền cần vai trò đã tồn tại, và guard từ chối
> mọi route chưa có bản ghi quyền.

Sau khi seed quyền, **cache quyền-theo-vai-trò phải được xoá** (FR-040). Nếu quên bước này,
mọi route mới trả `403` cho tất cả mọi người kể cả admin — đây là lỗi đã từng xảy ra thật và
được ghi trong constitution.

---

## Kiểm chứng theo thứ tự ưu tiên của spec

Mỗi mục dưới đây tương ứng một user story. Làm đúng thứ tự: story sau dựa trên kết quả của
story trước.

### 1. Admin cấp quyền (Story 1 — P1)

Đăng nhập bằng tài khoản admin do seed tạo, rồi tạo một tài khoản mới qua endpoint quản trị.

**Đạt khi**: tài khoản xuất hiện trong danh sách với trạng thái *chưa-đăng-nhập* và vai trò
`TESTER`. Tạo lại cùng email → `422` chỉ đúng trường `email`. Thử lại với cùng email nhưng
khác hoa thường → vẫn `422` (FR-004).

**Không đạt nếu**: hộp thư của người được cấp nhận được bất kỳ email nào (FR-005).

### 2. Đăng nhập bằng mật khẩu (Story 2 — P1)

Đăng nhập bằng email và mật khẩu tạm vừa đặt.

**Đạt khi**: nhận được cặp token, gọi được một API cần xác thực, và trạng thái tài khoản
chuyển sang *đã-kích-hoạt* (FR-009).

**Hai phép thử dễ bỏ sót**:
- Gõ **username** thay vì email → bị từ chối (FR-006).
- Gõ một email **không tồn tại** và một email **có tồn tại nhưng sai mật khẩu** → hai phản
  hồi phải **giống hệt nhau**, kể cả mã trạng thái, thân phản hồi và thời gian phản hồi
  (FR-008, SC-008).

### 3. Đăng nhập bằng Google/GitHub (Story 3 — P1)

Cần client id/secret thật và một địa chỉ chuyển hướng nằm trong danh sách cho phép.

**Đạt khi**: email ở nhà cung cấp trùng email đã được cấp quyền → vào được, và liên kết được
tạo. Lần sau vào bằng chính nhà cung cấp đó → nhận diện qua **liên kết**, không qua email.

**Phép thử quan trọng nhất của cả feature**: đăng nhập bằng một tài khoản Google có email
**chưa** được admin cấp quyền → bị từ chối, và **số tài khoản trong hệ thống không đổi**
(FR-014, SC-001, SC-002). Đây là chỗ một luồng social login thông thường sẽ âm thầm tạo tài
khoản mới và phá vỡ toàn bộ mô hình.

**Phép thử cấu hình**: tạm bỏ client secret của Google rồi khởi động lại → app phải **từ chối
khởi động**, không phải chạy rồi lỗi `500` khi có người bấm đăng nhập (FR-042).

### 4. Thu hồi quyền (Story 4 — P1)

Trong lúc người dùng đang có phiên hợp lệ, admin thu hồi quyền.

**Đạt khi**: request kế tiếp của người đó bị từ chối **mà không cần chờ token hết hạn**
(SC-003, SC-015). Refresh token cũ **không** đổi được lấy token mới (FR-051). Mã OTP đang chờ
của họ không còn dùng được (FR-055).

**Phép thử về rò rỉ**: gõ email của người vừa bị khoá kèm mật khẩu **sai** → phản hồi phải
giống hệt trường hợp email không tồn tại. Gõ kèm mật khẩu **đúng** → mới được báo "tài khoản
bị khoá" (FR-008a).

**Phép thử bảo vệ**: admin tự thu hồi mình → từ chối. Khi chỉ còn một admin hoạt động, thu hồi
hoặc hạ vai trò admin đó → từ chối (FR-035).

### 5. Quản lý mật khẩu và chống dò (Story 5 — P2)

**Đạt khi**:
- Tự đổi mật khẩu → phiên hiện tại **vẫn dùng được** (FR-053).
- Đặt lại qua OTP, hoặc admin đặt lại hộ → mọi phiên trước đó **chết** (FR-053, SC-017).
- Mật khẩu 7 ký tự → bị từ chối ở **cả bốn** luồng: admin tạo, tự đổi, OTP, admin đặt lại
  (FR-052).
- Nhập sai OTP quá ngưỡng → mã bị tiêu huỷ, phải xin mã mới; mã đúng gửi sau đó cũng không
  còn tác dụng (FR-056).
- Gõ sai mật khẩu **2 lần** rồi gõ đúng → vẫn vào được, không bị chặn (SC-018).
- Người lạ gõ sai mật khẩu của một tài khoản hàng loạt → chủ tài khoản **vẫn đăng nhập được**
  từ máy của họ (FR-057a).

### 6. Quản trị và phân quyền (Story 6 — P2)

**Đạt khi**: danh sách phân trang, lọc theo trạng thái và tìm kiếm trả đúng tập mong đợi;
đổi vai trò một người từ `TESTER` sang `ADMIN` thì quyền mới có hiệu lực ở **request kế tiếp**
của họ, không bắt đăng nhập lại (FR-038).

**Phép thử phân quyền**: đăng nhập bằng tài khoản `TESTER` rồi gọi lần lượt **mọi** endpoint
quản trị → tất cả phải `403` (FR-039).

---

## Kiểm chứng tầng Organization

Hai phép thử này chứng minh phần "dựng sẵn cho nhiều tổ chức" thực sự hoạt động:

1. **SC-009** — thêm một Organization thứ hai thẳng vào cơ sở dữ liệu, tạo ở đó một tài khoản
   **trùng email** với người ở Organization thứ nhất. Thao tác phải thành công và hai tài khoản
   độc lập. Kiểm cả phần OTP: xin mã cho người ở tổ chức này **không được** ghi đè mã của người
   kia (research R9).
2. **FR-046a** — khi tồn tại hai Organization `ACTIVE`, luồng đăng nhập phải **thất bại rõ
   ràng**, không âm thầm chọn một cái.

> Nhớ dọn Organization thứ hai sau khi thử, vì mọi thứ còn lại trong feature này giả định chỉ
> có một.

---

## Chạy kiểm thử tự động

> **Lưu ý (2026-12-03)**: bộ kiểm thử đầu-cuối mô tả trong mục này **không còn trong repo** —
> chủ repo quyết định không đưa tệp test lên. Các kịch bản kiểm chứng ở những mục trên vẫn
> làm tay được; phần tự động hoá thì không. Xem đầu `tasks.md`.

Repo có sẵn hai cấu hình: kiểm thử đơn vị (tệp `*.spec.ts`) và kiểm thử đầu-cuối (tệp
`*.e2e-spec.ts`), chạy bằng hai lệnh npm riêng.

Trước khi mở PR, ba cổng chất lượng phải xanh theo Nguyên tắc IV: lint (type-aware), test, và
build. Không dùng cờ bỏ qua hook để vượt qua.

**Khuyến nghị phân bổ**: logic quyết định thuần tuý (thứ tự kiểm ở cửa đăng nhập, chuẩn hoá
danh tính nhà cung cấp, bộ đếm chống dò) kiểm ở tầng đơn vị. Những gì chỉ sai khi có cơ sở dữ
liệu thật — ràng buộc duy nhất không phân biệt hoa thường, hai đăng nhập social chạy song song,
ghi đè mã OTP giữa hai Organization — **phải** kiểm ở tầng đầu-cuối, vì bản giả lập sẽ không
bao giờ tái hiện được.
