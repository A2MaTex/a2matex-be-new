# Specification Quality Checklist: Xác thực theo lời mời (Invite-only Authentication)

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-02
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs) — *đạt có điều kiện, xem Ghi chú 1*
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders — *đạt có điều kiện, xem Ghi chú 1*
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification — *đạt có điều kiện, xem Ghi chú 1*

## Kết quả chạy validation

Spec được soạn trước khi chạy bước validation này, nên vòng kiểm tra là thật chứ không phải
hình thức. Hai hạng mục **trượt ở vòng 1** và đã được sửa; một hạng mục đạt nhưng kèm điều
kiện cần người quyết định xác nhận.

### Vòng 1 — hai hạng mục trượt

**1. "Success criteria are measurable" — TRƯỢT.**
Cả 11 tiêu chí ban đầu (SC-001 → SC-011) đều là tiêu chí *kiểm chứng đúng/sai*, không có
tiêu chí định lượng nào về thời gian, hiệu năng hay khối lượng. Hướng dẫn của spec-kit yêu
cầu có **cả hai** loại.

*Đã sửa*: bổ sung SC-012 → SC-015 với mốc cụ thể — cấp quyền dưới 1 phút; danh sách tài
khoản dưới 2 giây ở quy mô 1.000 tài khoản; đăng nhập mật khẩu dưới 2 giây và social dưới
5 giây; thu hồi quyền có hiệu lực dưới 5 giây.

**2. "Success criteria are technology-agnostic" — TRƯỢT ở hai mục.**

- SC-009 viết *"không cần sửa bất kỳ ràng buộc dữ liệu nào"* — "ràng buộc dữ liệu" là từ
  vựng của tầng triển khai.
- SC-011 viết *"không có bản ghi gán-vai-trò-hệ-thống nào…"* — nói về bản ghi, tức là cấu
  trúc lưu trữ.

*Đã sửa*: viết lại cả hai theo góc nhìn quan sát được từ bên ngoài — SC-009 mô tả hành vi
("hai tài khoản tồn tại độc lập"), SC-011 mô tả ràng buộc nghiệp vụ ("mỗi tài khoản có đúng
một vai trò hệ thống, và không vai trò nào gắn với một Team cụ thể").

### Vòng 2 — toàn bộ hạng mục đạt

Kiểm tra lại sau khi sửa: 16/16 hạng mục đạt, trong đó 3 hạng mục đạt kèm điều kiện ở Ghi
chú 1 dưới đây.

## Ghi chú

### Ghi chú 1 — Lệch có chủ đích khỏi "no implementation details"

Spec này **cố ý** mang theo một lượng chi tiết triển khai mà hướng dẫn chung của spec-kit
khuyên tránh. Lý do: Constitution của repo (mục Governance) tự tuyên bố có vị trí cao hơn
mọi quy ước không chính thức khác, và ba nguyên tắc của nó bắt buộc những chi tiết này phải
nằm trong spec chứ không phải đợi tới plan:

| Nơi lệch | Bắt buộc bởi | Nếu bỏ ra thì sao |
| --- | --- | --- |
| FR-040 (route mới phải có bản ghi Permission, phải xoá cache sau khi seed) | Nguyên tắc II | Guard từ chối mọi route mới với lỗi 403, kể cả admin. Đây là bug đã từng xảy ra thật, được ghi trong chính constitution |
| FR-041 (thay đổi schema phải kèm migration trong cùng PR) | Nguyên tắc III | Migration lỗi đã từng chặn deploy, constitution dẫn chứng hai commit cụ thể |
| FR-042 (biến môi trường mới phải qua schema cấu hình, app từ chối khởi động nếu sai) | Nguyên tắc I | Cấu hình sai lọt tới production |
| Mục Giả định: hình dạng ràng buộc duy nhất của email/username/liên kết nhà cung cấp | Nguyên tắc III | Đây là phát hiện đã kiểm chứng trên repo — migration khởi tạo **không** tạo index duy nhất nào cho `User`. Nếu không ghi ở đây, người viết plan không có cách nào biết, và FR-004 trở thành kiểm tra rỗng |

Ba hạng mục "đạt có điều kiện" ở trên là do lệch này. Cách giữ cho phần thân spec vẫn sạch:
toàn bộ chi tiết triển khai được dồn vào **Giả định** và **Tái sử dụng từ a2matex-be** —
hai mục mà template vốn dành cho dependency và ràng buộc sẵn có — cộng với đúng một nhóm FR
được đánh dấu rõ là "Ràng buộc nền tảng (theo Constitution)". Các mục bắt buộc còn lại
(User Scenarios, Requirements phần nghiệp vụ, Success Criteria) không chứa tên công nghệ nào.

**Cần xác nhận**: nếu chủ repo muốn spec tuyệt đối trung lập công nghệ, bốn dòng trong bảng
trên phải chuyển sang `plan.md`, và constitution nên được sửa qua `/speckit-constitution` để
hai tài liệu không mâu thuẫn nhau. Không nên lặng lẽ làm khác đi — chính constitution cấm
điều đó.

### Ghi chú 2 — Quy trình đã đi khác chuẩn ở vòng hỏi đáp

`/speckit-specify` giới hạn tối đa 3 marker `[NEEDS CLARIFICATION]`. Spec này được chốt qua
**11 câu hỏi** đặt trực tiếp cho chủ repo trong 3 vòng, trước khi viết. Kết quả là spec vào
bước validation với 0 marker còn lại. Đổi lại, lịch sử quyết định không nằm trong spec dưới
dạng marker — nó nằm rải trong mục **Giả định**. Nếu cần truy vết "vì sao chốt thế này",
đọc mục đó chứ không tìm marker.

### Ghi chú 3 — Những thứ chưa làm, không thuộc bước này

- Branch `001-auth-invite-only` **chưa được tạo**; repo đang ở `chore/base-from-a2matex-be`.
  Spec-kit tạo branch qua `before_specify` hook, mà repo này không có `.specify/extensions.yml`
  nên bước đó vốn không tự chạy.
- `specs/` chưa được commit.

### Vòng 3 — rà soát đối địch (ngoài phạm vi checklist chuẩn)

Checklist chuẩn kiểm **hình thức**, không kiểm mâu thuẫn nội dung. Một vòng rà riêng đối
chiếu từng FR với nhau và với code kế thừa đã tìm ra **12 điểm hở**, trong đó 2 điểm làm
thay đổi hành vi hoặc có hệ quả bảo mật:

| # | Phát hiện | Bằng chứng | Xử lý |
| --- | --- | --- | --- |
| 1 | Spec tự mâu thuẫn về phiên: FR-021/023 viết "thiết bị" số ít, FR-031 viết "mọi thiết bị" số nhiều — và **không nhánh nào khớp code**. Code kế thừa giữ đúng một bản ghi phiên mỗi tài khoản, nên đăng xuất ở một nơi giết mọi nơi | `createDevice` làm `findFirst({userId})` rồi *update*; `logout` set `isActive:false`; guard bắt buộc phiên active | Chủ repo chọn **giữ nguyên hành vi**. Viết lại FR-023 thành "đăng xuất là đăng xuất khỏi mọi nơi", FR-031 khớp theo, ghi đánh đổi vào Giả định, đưa màn hình quản lý thiết bị vào Out of Scope |
| 2 | **OTP dò cạn được**: mã 6 chữ số, hạn 5 phút, không giới hạn số lần sai, và không có rate limiting ở bất kỳ đâu trong repo | `validateVerificationCode` chỉ so mã và hạn; `grep` toàn repo không có throttler | Thêm nhóm FR-056 → FR-059 (giới hạn lần sai, chậm dần khi sai mật khẩu, giới hạn tần suất gửi OTP, không rò thông tin khi bị chặn) + SC-016, SC-018 |
| 3 | Bảng "Tái sử dụng" ghi phần phiên là "Giữ nguyên" — sai. FR-031 đòi vô hiệu hoá **toàn bộ** refresh token nhưng code cũ chỉ xoá được từng dòng | `deleteRefreshToken` nhận `{id}` hoặc `{token}` | Sửa ô đó, nêu rõ là năng lực mới |
| 4 | Refresh token còn hạn của một phiên đã chết vẫn đổi được cặp token mới trông hợp lệ | `rotateRefreshToken` không kiểm trạng thái phiên | Thêm FR-051 |
| 5 | SC-013 đo ở 1.000 tài khoản, Giả định viết "hàng chục đến hàng trăm" | — | Nêu rõ 1.000 là dư địa có chủ đích |
| 6 | FR-018 đòi "tài khoản chưa bị xoá" nhưng không endpoint nào tạo ra trạng thái đó | — | Ghi chú lý do giữ điều kiện; đưa "xoá tài khoản" vào Out of Scope |
| 7 | FR-035 dùng "admin đang hoạt động" mà không định nghĩa | — | Định nghĩa rõ, kèm đánh đổi đã biết |
| 8 | Cửa social login có 3 kết cục từ chối, không nêu thứ tự — thứ tự quyết định thông tin rò ra | FR-014 vs Story 4 kb.3 vs FR-019 | Thêm FR-060 chốt thứ tự |
| 9 | `username` bắt buộc và duy nhất nhưng **không chỗ nào nói dùng để làm gì** (FR-006 loại nó khỏi vai trò định danh đăng nhập) | — | Thêm FR-002a, kèm gợi ý xem lại nếu feature sau không cần |
| 10 | Tài khoản bị khoá yêu cầu OTP quên mật khẩu → không định nghĩa | — | FR-054 |
| 11 | OTP đang chờ khi thu hồi quyền / đặt lại mật khẩu → không định nghĩa | — | FR-055 |
| 12 | Tạo/sửa/xoá Organization: seed tạo cái đầu, không gì tạo cái sau, Out of Scope không nói | Bối cảnh ghi Company Admin "Quản lý Organization" | Đưa vào Out of Scope |

Bốn quyết định do chủ repo chốt trong vòng này: giữ mô hình một phiên dùng chung; chống dò
cả OTP lẫn mật khẩu; đặt lại mật khẩu (OTP/admin) giết phiên còn tự đổi thì giữ; mật khẩu
tối thiểu 8 ký tự không bắt kiểu ký tự.

### Vòng 4 — rà lại chính các sửa đổi của vòng 3

Vòng 3 thêm 11 FR trong một lượt, nên vòng 4 soi riêng phần đó. Tìm thêm **5 điểm**, trong
đó 2 điểm là do chính bản vá vòng 3 để lại:

| # | Phát hiện | Xử lý |
| --- | --- | --- |
| 13 | **Bản vá vòng 3 không nhất quán với chính nó**: FR-054 bịt rò trạng thái "bị khoá" ở cửa OTP nhưng bỏ sót cửa mật khẩu. Code cũ kiểm `BANNED` **trước** khi so mật khẩu, nên gõ email kèm mật khẩu bừa là biết email có trong tổ chức. Mâu thuẫn thẳng với FR-008 và SC-008 | Thêm **FR-008a** — nguyên tắc chung cho cả ba cửa: chỉ tiết lộ trạng thái sau khi người gọi chứng minh được quyền sở hữu, với định nghĩa "chứng minh" riêng cho từng cửa. Sửa Story 4 kb.3 và tách kb.4 |
| 14 | **FR-057 tự mở một lỗ mới**: làm chậm theo email nghĩa là người lạ gõ sai mật khẩu của người khác hàng nghìn lần sẽ khoá được họ ra ngoài | Thêm FR-057a: phải là làm chậm, không phải khoá tài khoản |
| 15 | **`VerificationCode` là bảng duy nhất còn khoá trên email trần** — không có `organizationId` lẫn `userId`, mà thao tác tạo mã là ghi đè theo `(email, loại mã)`. Theo FR-044 hai người ở hai Organization dùng chung email sẽ **dùng chung một dòng OTP**. Phá thẳng SC-009 | Bổ sung vào mục ràng buộc duy nhất: khoá phải thành `(organizationId, email, loại mã)`. Đã soát `Device`, `RefreshToken`, `Profile` — đều neo gián tiếp qua tài khoản, nên đây là trường hợp cuối của loại lỗi này |
| 16 | FR-046 không nói hệ thống làm gì nếu thực tế có >1 Organization | Thêm FR-046a: phải thất bại rõ ràng, không được tự chọn |
| 17 | FR-053 không nói admin dùng chức năng "đặt lại hộ" lên chính mình thì sao | Làm rõ: quy tắc áp theo luồng được dùng, không theo người dùng |

Hai lỗi hình thức cũng đã sửa: mục `3a.` trong danh sách đánh số của Story 4 không render
thành phần tử danh sách (đã đánh số lại 3→7), và quy ước mã có hậu tố chữ giờ được nêu rõ ở
đầu mục Requirements để không ai dẫn nhầm `FR-057` khi định nói `FR-057a`.

**Đánh giá hội tụ**: ba vòng rà liên tiếp cho 12 → 5 → 0 phát hiện cấu trúc. Loại lỗi
"ràng buộc chưa neo theo Organization" đã đóng sau khi soát hết các bảng. Bề mặt còn lại là
biên tập, không phải cấu trúc. Dừng rà ở đây là hợp lý; vòng sau nên là `/speckit-plan`
chứ không phải thêm một vòng soi spec.

## Trạng thái

**ĐẠT** — 16/16 hạng mục của checklist chuẩn, với 3 hạng mục kèm điều kiện ở Ghi chú 1.
Hai vòng rà đối địch đã đóng 17/17 điểm hở. Spec hiện có **64 FR** và **18 SC**.
Sẵn sàng cho `/speckit-plan`. `/speckit-clarify` không cần thiết vì không còn marker nào.
