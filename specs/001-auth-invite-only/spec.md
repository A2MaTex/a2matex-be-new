# Feature Specification: Xác thực theo lời mời (Invite-only Authentication)

**Feature Branch**: `001-auth-invite-only` *(chưa tạo — hiện đang ở `chore/base-from-a2matex-be`)*

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Project hướng tới một tổ chức. Tài khoản admin sẽ add email của những người mà admin muốn họ có quyền truy cập website, và không có phần register. Sau khi add email, người dùng có thể login bằng tài khoản, Google hoặc GitHub với email đã được add. Sử dụng lại phần auth của a2matex-be và sửa lại cho đúng hướng mới."

Bổ sung sau đó: mô hình Actors & Roles gồm hai system role (`ADMIN` quản trị toàn Organization, `TESTER` thực hiện nghiệp vụ kiểm thử) và năm contextual role gắn theo đối tượng (Team Manager, Team Member, Project Assignee, Project Collaborator, Execution Assignee); một Tester có thể đồng thời giữ nhiều contextual role khác nhau ở các Team khác nhau.

## Bối cảnh

Hệ thống phục vụ **nội bộ một tổ chức**, không phải thị trường mở. Mỗi instance A2MaTeX hiện
chỉ vận hành đúng một Organization, nhưng tầng dữ liệu được dựng sẵn cho nhiều Organization
(xem FR-043 → FR-047). Không có đăng ký công khai: người lạ không thể tự tạo tài khoản bằng
bất kỳ cách nào, kể cả qua Google hay GitHub.
Quyền truy cập bắt đầu từ một hành động duy nhất — **admin cấp tài khoản cho một email cụ
thể** — và kết thúc bằng một hành động duy nhất: **admin thu hồi**.

Hệ quả quan trọng cho toàn bộ spec này: **email là ranh giới quyền truy cập**. Mọi cửa đăng
nhập (mật khẩu, Google, GitHub) đều chỉ mở cho email đã được admin cấp từ trước, và không
cửa nào được phép tạo ra tài khoản mới.

### Mô hình phân quyền hai tầng

Phân quyền của A2MaTeX gồm hai tầng khác hẳn nhau về bản chất. Spec này **chỉ làm tầng 1**,
nhưng ghi lại ranh giới để tầng 2 không bị thiết kế vào thế bí.

| | Tầng 1 — System role | Tầng 2 — Contextual role |
| --- | --- | --- |
| Giá trị | `ADMIN`, `TESTER` | Team Manager, Team Member, Project Assignee, Project Collaborator, Execution Assignee |
| Trả lời câu hỏi | "Người này được gọi *loại* endpoint nào?" | "Người này được tác động lên *đối tượng cụ thể nào*?" |
| Phạm vi | Toàn Organization | Một Team / một Project / một Test Session |
| Số lượng mỗi người | Đúng một | Nhiều, khác nhau trên từng đối tượng |
| Spec | **001 (spec này)** | Spec sau |

Một TESTER có thể đồng thời là Manager của Team A, Member của Team B và Assignee trong Team
C. Đây chính là lý do hai tầng không được trộn: tầng 1 là một giá trị duy nhất gắn với con
người, tầng 2 là một tập quan hệ gắn với từng đối tượng.

**Company Admin** (vai trò `ADMIN`) chịu trách nhiệm quản trị toàn bộ instance: Organization,
tài khoản, Team và việc chỉ định Manager cho mỗi Team; ứng dụng, môi trường kiểm thử, Runner,
thiết bị và tài khoản test; quota và giới hạn thực thi đồng thời; cấp/thu hồi entitlement
liên Team; chính sách bảo mật, lưu trữ và audit; báo cáo toàn doanh nghiệp; chuyển giao quyền
khi nhân viên nghỉ việc. Spec 001 chỉ hiện thực phần **quản trị tài khoản** trong danh sách
đó — phần còn lại thuộc các feature sau, nhưng đều giả định tầng 1 do spec này dựng lên.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin cấp quyền truy cập cho một người (Priority: P1)

Admin mở trang quản trị, nhập email, username, họ tên và một mật khẩu tạm cho người sắp
được cấp quyền. Hệ thống tạo tài khoản ở trạng thái "chưa đăng nhập lần nào" và gán vai trò
TESTER. Admin tự chuyển email + mật khẩu tạm cho người đó qua kênh nội bộ (chat,
trực tiếp) — hệ thống không gửi email nào.

**Why this priority**: Đây là cửa duy nhất để một người có mặt trong hệ thống. Không có nó
thì không ai ngoài admin seed ban đầu đăng nhập được, và mọi user story còn lại đều vô nghĩa.

**Independent Test**: Admin gọi API tạo tài khoản với một email chưa tồn tại → tài khoản xuất
hiện trong danh sách quản trị với trạng thái "chưa đăng nhập", mang vai trò TESTER.

**Acceptance Scenarios**:

1. **Given** admin đã đăng nhập và email `an@cty.com` chưa có trong hệ thống, **When** admin tạo tài khoản cho email đó kèm username, họ tên và mật khẩu tạm, **Then** tài khoản được tạo ở trạng thái chưa-đăng-nhập, được gán vai trò TESTER, và xuất hiện trong danh sách quản trị.
2. **Given** `an@cty.com` đã có tài khoản, **When** admin tạo lại tài khoản cho chính email đó, **Then** hệ thống từ chối và nêu rõ email đã tồn tại; không có tài khoản thứ hai nào được tạo.
3. **Given** username `an.nguyen` đã thuộc về người khác, **When** admin tạo tài khoản mới với username đó, **Then** hệ thống từ chối và nêu rõ username đã tồn tại.
4. **Given** một TESTER đã đăng nhập, **When** người đó gọi API tạo tài khoản, **Then** hệ thống từ chối vì thiếu quyền.
5. **Given** hệ thống đang chạy, **When** bất kỳ ai gọi một endpoint đăng ký công khai, **Then** không tồn tại endpoint nào như vậy.

---

### User Story 2 - Người được cấp quyền đăng nhập bằng mật khẩu (Priority: P1)

Người dùng nhận email + mật khẩu tạm từ admin, vào trang đăng nhập, nhập email và mật khẩu,
và vào được hệ thống. Lần đăng nhập đầu tiên đánh dấu tài khoản là đã kích hoạt.

**Why this priority**: Cùng với Story 1, đây là lát cắt nhỏ nhất tạo thành một sản phẩm dùng
được: admin cấp quyền → người dùng vào được. Google/GitHub là tiện lợi thêm, không bắt buộc.

**Independent Test**: Tạo tài khoản qua Story 1, đăng nhập bằng email + mật khẩu tạm → nhận
được phiên làm việc hợp lệ và gọi được API cần xác thực.

**Acceptance Scenarios**:

1. **Given** tài khoản `an@cty.com` vừa được admin tạo và chưa từng đăng nhập, **When** người dùng đăng nhập đúng email và mật khẩu tạm, **Then** hệ thống cấp phiên làm việc và chuyển trạng thái tài khoản sang đã-kích-hoạt.
2. **Given** tài khoản đã kích hoạt, **When** người dùng đăng nhập lại đúng mật khẩu, **Then** phiên mới được cấp và trạng thái giữ nguyên đã-kích-hoạt.
3. **Given** email `la@ngoai.com` chưa bao giờ được admin cấp quyền, **When** người đó thử đăng nhập bằng email và một mật khẩu bất kỳ, **Then** hệ thống từ chối với cùng một thông báo như trường hợp sai mật khẩu, không hé lộ email có tồn tại hay không.
4. **Given** tài khoản tồn tại, **When** người dùng nhập sai mật khẩu, **Then** hệ thống từ chối và không cấp phiên nào.
5. **Given** người dùng nhập username thay vì email ở ô đăng nhập, **When** gửi đi, **Then** hệ thống từ chối vì chỉ chấp nhận email.

---

### User Story 3 - Đăng nhập bằng Google hoặc GitHub với email đã được cấp quyền (Priority: P1)

Người dùng bấm "Đăng nhập với Google" (hoặc GitHub). Nếu email ở nhà cung cấp trùng với email
admin đã cấp quyền, hệ thống liên kết tài khoản nhà cung cấp đó với tài khoản sẵn có và cho
vào. Từ lần sau, chính liên kết đó nhận diện người dùng, không cần đối chiếu email nữa.

**Why this priority**: Yêu cầu nêu rõ cả ba cửa đăng nhập. Đây cũng là nơi dễ sai nhất: một
luồng social login mặc định sẽ *tự tạo tài khoản* cho bất kỳ ai có tài khoản Google, phá vỡ
toàn bộ mô hình invite-only.

**Independent Test**: Tạo tài khoản cho `an@cty.com` qua Story 1, đăng nhập bằng Google của
chính `an@cty.com` → vào được; đăng nhập bằng Google của một email chưa được cấp → bị từ chối
và **không** có tài khoản nào được tạo.

**Acceptance Scenarios**:

1. **Given** `an@cty.com` đã được admin cấp quyền và chưa từng dùng Google, **When** người đó đăng nhập bằng Google với email đã xác minh `an@cty.com`, **Then** hệ thống liên kết tài khoản Google với tài khoản sẵn có, cấp phiên, và chuyển trạng thái sang đã-kích-hoạt nếu đây là lần đăng nhập đầu tiên.
2. **Given** liên kết Google đã tồn tại, **When** người đó đăng nhập lại bằng Google, **Then** hệ thống nhận ra qua liên kết và cấp phiên, kể cả khi người đó đã đổi email ở phía Google.
3. **Given** email `la@ngoai.com` chưa được admin cấp quyền, **When** người đó đăng nhập bằng Google với email đó, **Then** hệ thống từ chối với thông báo "chưa được cấp quyền truy cập" và **không** tạo tài khoản, không tạo liên kết nào.
4. **Given** nhà cung cấp không trả về email, hoặc trả về email chưa được xác minh, **When** người dùng chưa có liên kết nào thử đăng nhập, **Then** hệ thống từ chối vì không thể đối chiếu email một cách an toàn.
5. **Given** `an@cty.com` đã liên kết Google, **When** người đó đăng nhập bằng GitHub cũng với email `an@cty.com`, **Then** hệ thống liên kết thêm GitHub vào cùng tài khoản đó; người dùng vẫn chỉ có một tài khoản duy nhất.
6. **Given** người dùng đã liên kết một tài khoản Google, **When** người đó thử liên kết một tài khoản Google **thứ hai** vào cùng tài khoản hệ thống, **Then** hệ thống từ chối: mỗi tài khoản chỉ giữ một liên kết cho mỗi nhà cung cấp.
7. **Given** địa chỉ chuyển hướng (redirect URI) do client gửi lên không nằm trong danh sách cho phép, **When** luồng social login bắt đầu, **Then** hệ thống từ chối trước khi liên hệ nhà cung cấp.

---

### User Story 4 - Admin thu hồi quyền truy cập (Priority: P1)

Một người rời tổ chức. Admin đánh dấu tài khoản là bị khoá. Người đó mất quyền truy cập ngay
lập tức ở mọi cửa — mật khẩu, Google, GitHub — và mọi phiên đang mở đều chết.

**Why this priority**: Cấp quyền mà không thu hồi được là lỗ hổng, không phải tính năng chưa
hoàn chỉnh. Cùng mức ưu tiên với việc cấp quyền.

**Independent Test**: Người dùng đang đăng nhập, admin thu hồi → request tiếp theo của người
đó bị từ chối, và mọi nỗ lực đăng nhập lại đều thất bại.

**Acceptance Scenarios**:

1. **Given** `an@cty.com` đang có phiên làm việc hợp lệ, **When** admin thu hồi quyền, **Then** mọi refresh token của tài khoản đó bị vô hiệu hoá và thiết bị bị đánh dấu không hoạt động.
2. **Given** tài khoản vừa bị thu hồi, **When** người đó gọi bất kỳ API cần xác thực nào bằng access token còn hạn, **Then** request bị từ chối.
3. **Given** tài khoản bị thu hồi, **When** người đó đăng nhập bằng mật khẩu **đúng**, hoặc bằng Google/GitHub đã liên kết, **Then** bị từ chối với lý do rõ ràng "tài khoản bị khoá".
4. **Given** tài khoản bị thu hồi, **When** có người gõ email đó kèm mật khẩu **sai**, **Then** phản hồi giống hệt trường hợp email không tồn tại — không được để lộ rằng email này có trong tổ chức và đang bị khoá (FR-008a).
5. **Given** tài khoản bị thu hồi, **When** admin khôi phục quyền, **Then** người đó đăng nhập lại được bằng mật khẩu và bằng các liên kết social cũ (liên kết không bị xoá khi thu hồi).
6. **Given** admin đang đăng nhập, **When** admin thu hồi quyền của chính mình, **Then** hệ thống từ chối.
7. **Given** hệ thống chỉ còn đúng một admin đang hoạt động, **When** ai đó cố thu hồi quyền hoặc hạ vai trò của admin đó, **Then** hệ thống từ chối để hệ thống không bao giờ rơi vào trạng thái không còn admin.

---

### User Story 5 - Quản lý mật khẩu (Priority: P2)

Người dùng đổi mật khẩu tạm do admin đặt sang mật khẩu của riêng mình. Nếu quên, họ tự đặt
lại qua mã OTP gửi về email. Nếu không truy cập được email nữa, admin đặt lại hộ.

**Why this priority**: Hệ thống vẫn chạy được mà không có nó (admin đặt mật khẩu tạm là đủ để
vào), nhưng mật khẩu do admin biết tồn tại vĩnh viễn là rủi ro thật.

**Independent Test**: Đăng nhập bằng mật khẩu tạm, đổi sang mật khẩu mới, đăng xuất, đăng nhập
lại bằng mật khẩu mới → thành công; mật khẩu cũ → thất bại.

**Acceptance Scenarios**:

1. **Given** người dùng đã đăng nhập, **When** họ đổi mật khẩu với mật khẩu hiện tại đúng, **Then** mật khẩu được cập nhật và mật khẩu cũ không còn dùng được.
2. **Given** người dùng đã đăng nhập, **When** họ đổi mật khẩu nhưng nhập sai mật khẩu hiện tại, **Then** hệ thống từ chối.
3. **Given** `an@cty.com` quên mật khẩu, **When** họ yêu cầu mã OTP đặt lại mật khẩu, **Then** hệ thống gửi mã về email đó và mã hết hạn sau một khoảng thời gian cấu hình được.
4. **Given** người dùng đã nhận OTP, **When** họ gửi OTP đúng kèm mật khẩu mới, **Then** mật khẩu được đặt lại và mã OTP bị tiêu huỷ (không dùng lại được).
5. **Given** email `la@ngoai.com` chưa được cấp quyền, **When** có người yêu cầu OTP cho email đó, **Then** hệ thống không gửi mã nào và phản hồi không tiết lộ email có tồn tại hay không.
6. **Given** admin đã đăng nhập, **When** admin đặt lại mật khẩu cho `an@cty.com`, **Then** mật khẩu mới có hiệu lực ngay, người dùng đăng nhập được bằng mật khẩu đó, và phiên đang mở của họ bị vô hiệu hoá.
7. **Given** người dùng đang đăng nhập, **When** họ tự đổi mật khẩu thành công, **Then** phiên hiện tại vẫn dùng được, không bắt đăng nhập lại.
8. **Given** người dùng đặt lại mật khẩu qua OTP, **When** thao tác thành công, **Then** mọi phiên đang mở của tài khoản đó bị vô hiệu hoá.
9. **Given** người dùng nhập sai OTP quá số lần cho phép, **When** họ nhập tiếp lần nữa — kể cả mã đúng, **Then** mã đã bị tiêu huỷ và họ phải yêu cầu mã mới.
10. **Given** tài khoản `an@cty.com` đang bị khoá, **When** người đó yêu cầu OTP quên mật khẩu, **Then** không mã nào được gửi và phản hồi giống hệt trường hợp email chưa được cấp quyền.
11. **Given** `an@cty.com` có một OTP đang còn hạn, **When** admin thu hồi quyền của tài khoản đó, **Then** mã OTP đó không còn dùng được.
12. **Given** người dùng đặt mật khẩu mới chỉ dài 7 ký tự, **When** gửi đi ở bất kỳ luồng nào (tự đổi, quên mật khẩu, admin tạo, admin đặt lại), **Then** hệ thống từ chối.

---

### User Story 6 - Admin xem và phân quyền (Priority: P2)

Admin xem danh sách những ai đang có quyền truy cập, ai đã đăng nhập lần nào chưa, ai đang bị
khoá; mở chi tiết một người để xem vai trò và các liên kết Google/GitHub; và đổi vai trò khi
cần (nâng một TESTER lên ADMIN, hoặc hạ một ADMIN xuống TESTER).

**Why this priority**: Cần cho vận hành thực tế, nhưng admin vẫn cấp và thu hồi quyền được mà
không có màn hình danh sách.

**Independent Test**: Tạo vài tài khoản, gọi API danh sách có phân trang và lọc theo trạng
thái → trả về đúng tập tài khoản mong đợi.

**Acceptance Scenarios**:

1. **Given** hệ thống có nhiều tài khoản, **When** admin xem danh sách, **Then** kết quả được phân trang và mỗi dòng cho biết email, username, họ tên, vai trò, trạng thái, thời điểm tạo.
2. **Given** admin muốn tìm một người, **When** admin lọc theo trạng thái hoặc tìm theo email/username/họ tên, **Then** danh sách thu hẹp đúng theo điều kiện.
3. **Given** một tài khoản đã liên kết Google, **When** admin xem chi tiết tài khoản đó, **Then** thông tin hiển thị gồm vai trò và danh sách nhà cung cấp đã liên kết.
4. **Given** `an@cty.com` đang là TESTER, **When** admin đổi vai trò hệ thống thành ADMIN, **Then** quyền mới có hiệu lực ở request kế tiếp của người đó mà không cần họ đăng nhập lại.
5. **Given** một TESTER đã đăng nhập, **When** người đó gọi bất kỳ API quản trị nào ở trên, **Then** hệ thống từ chối vì thiếu quyền.

---

### Edge Cases

- **Email khác hoa/thường**: admin cấp quyền cho `An@Cty.com`, người dùng đăng nhập bằng `an@cty.com` hoặc Google trả về `AN@CTY.COM` → vẫn là cùng một tài khoản. Đối chiếu email không phân biệt hoa thường ở mọi cửa.
- **Email chứa ký tự đặc biệt**: email dạng `a_b@cty.com` phải khớp đúng chính nó, không được khớp nhầm sang `axb@cty.com` do cơ chế so khớp dùng ký tự đại diện.
- **Hai lần đăng nhập social cùng lúc**: cùng một người bấm đăng nhập hai lần song song, cả hai cùng thấy "chưa có liên kết" → chỉ một liên kết được tạo, lần còn lại phải kết thúc bằng một phiên hợp lệ chứ không phải lỗi hệ thống.
- **Nhà cung cấp lỗi hoặc treo**: Google/GitHub trả lỗi, trả dữ liệu sai định dạng, hoặc không phản hồi → hệ thống phải thất bại trong một khoảng thời gian có giới hạn với thông báo "dịch vụ tạm thời không khả dụng", không treo request vô hạn.
- **Nhà cung cấp chưa được cấu hình**: chưa khai báo client id/secret cho Google hoặc GitHub → cửa đó trả về "chưa được cấu hình", không phải lỗi 500.
- **Mã uỷ quyền dùng lại**: mã uỷ quyền từ nhà cung cấp chỉ dùng được một lần; gửi lại mã cũ → từ chối.
- **Refresh token dùng lại**: một refresh token đã được dùng để làm mới phiên thì không dùng lại được lần hai.
- **Vai trò bị vô hiệu hoá**: tài khoản còn trạng thái bình thường nhưng vai trò của nó bị vô hiệu hoá → không đăng nhập được ở cả ba cửa, với cùng một thông báo như tài khoản không tồn tại.
- **Thu hồi giữa phiên**: admin thu hồi đúng lúc người dùng đang làm mới phiên → kết quả cuối cùng phải là người đó mất quyền, không phải được cấp phiên mới.
- **Admin cấp quyền cho chính email của mình**: email đã tồn tại → từ chối như mọi email trùng khác.
- **Đăng nhập ở máy thứ hai rồi đăng xuất ở đó**: máy thứ nhất cũng mất quyền truy cập. Đây là hành vi đã chốt (FR-023), nhưng giao diện phải nói rõ "đăng xuất khỏi mọi thiết bị" để người dùng không bất ngờ.
- **Refresh token còn hạn nhưng phiên đã chết**: sau khi đăng xuất ở nơi khác hoặc sau khi admin thu hồi quyền, một refresh token chưa hết hạn vẫn nằm trong tay client → phải bị từ chối thẳng, không được đổi lấy cặp token mới trông hợp lệ nhưng vô dụng (FR-051).
- **Tài khoản vừa bị khoá nhưng đang giữ OTP còn hạn**: mã phải chết theo tài khoản, không được dùng để đặt lại mật khẩu rồi quay lại (FR-055).
- **Dò OTP**: cùng một email bị bắn hàng nghìn mã sai → mã bị tiêu huỷ sau N lần và yêu cầu mã mới bị giới hạn tần suất, nên không thể quét cạn không gian 6 chữ số (FR-056, FR-058).
- **Một tài khoản mang hai vai trò hệ thống do dữ liệu cũ**: quyền hiệu lực là phần giao, và tài khoản phải lộ ra trong danh sách quản trị để admin sửa — không được chọn bừa một vai trò (FR-050).

## Requirements *(mandatory)*

### Functional Requirements

> **Quy ước đánh số**: mã có hậu tố chữ (`FR-008a`, `FR-046a`, `FR-057a`…) là yêu cầu được
> bổ sung **sau** vòng rà soát và gắn chặt với yêu cầu cùng số — ví dụ FR-008a làm rõ FR-008
> chứ không thay thế nó. Khi tham chiếu, phải dẫn đúng mã đầy đủ: `FR-057` và `FR-057a` là
> hai yêu cầu khác nhau. Số đã cấp không bao giờ được dùng lại cho yêu cầu khác.

#### Cấp quyền truy cập

- **FR-001**: Hệ thống KHÔNG được cung cấp bất kỳ cách nào để người dùng tự tạo tài khoản. Không có endpoint đăng ký công khai, và không luồng đăng nhập nào — kể cả Google và GitHub — được phép tạo tài khoản mới.
- **FR-002**: Admin PHẢI tạo được tài khoản cho một email, cung cấp đồng thời: email, username, họ tên, và mật khẩu tạm.
- **FR-002a**: `username` là **định danh hiển thị ngắn** của một người trong tổ chức — dùng để nhắc tên trong giao diện, trong báo cáo và trong các tính năng sau (giao việc kiểm thử, gán Project). Nó **không** phải định danh đăng nhập (FR-006). Nó bắt buộc duy nhất vì phải trỏ tới đúng một người khi hiển thị, và vì admin tìm kiếm theo nó (FR-036). Nếu các feature sau không thực sự cần định danh hiển thị riêng, yêu cầu duy nhất này nên được xem xét bỏ cùng với chi phí xử lý trùng mà nó đặt lên admin.
- **FR-003**: Tài khoản mới tạo PHẢI ở trạng thái **chưa-đăng-nhập** và PHẢI được gán vai trò hệ thống `TESTER` một cách tự động. Admin nâng lên `ADMIN` sau bằng thao tác đổi vai trò (FR-038), không chọn vai trò ngay lúc tạo.
- **FR-004**: Hệ thống PHẢI từ chối tạo tài khoản khi email đã thuộc về một tài khoản khác hoặc khi username đã được dùng, và PHẢI nêu rõ trường nào gây xung đột. **Cả hai** đều so khớp **không phân biệt hoa thường**: `An.Nguyen` và `an.nguyen` là cùng một username, giống như với email. *(Nêu rõ vì vế username trước đây bị bỏ lửng, trong khi ràng buộc duy nhất ở tầng dữ liệu vốn đã không phân biệt hoa thường — để lệch nhau thì tầng ứng dụng cho qua rồi tầng dữ liệu mới chặn, và lỗi hiện ra dưới dạng xung đột khó hiểu thay vì thông báo rõ trường nào trùng.)*
- **FR-005**: Hệ thống KHÔNG gửi email nào khi admin tạo tài khoản. Việc chuyển mật khẩu tạm cho người dùng nằm ngoài hệ thống.

#### Đăng nhập bằng mật khẩu

- **FR-006**: Người dùng PHẢI đăng nhập được bằng **email** và mật khẩu. Hệ thống KHÔNG chấp nhận username làm định danh đăng nhập.
- **FR-007**: Đối chiếu email khi đăng nhập PHẢI không phân biệt hoa thường và PHẢI khớp chính xác chuỗi email, không diễn giải ký tự nào trong email thành ký tự đại diện.
- **FR-008**: Email không tồn tại và mật khẩu sai PHẢI trả về cùng một thông báo, để phản hồi không cho biết email nào đang có trong tổ chức.
- **FR-008a**: **Nguyên tắc chung cho cả ba cửa — chỉ tiết lộ sau khi người gọi đã chứng minh quyền sở hữu.** Trạng thái thật của một tài khoản (bị khoá, không có vai trò hoạt động) CHỈ được nói ra sau khi người gọi chứng minh được họ sở hữu tài khoản đó. Chứng minh đó là gì tuỳ cửa:
  - **Cửa mật khẩu**: mật khẩu khớp. Trước khi khớp, mọi thất bại trả về cùng một thông báo như FR-008 — kể cả khi tài khoản đang bị khoá. Sau khi khớp, nếu tài khoản bị khoá thì mới báo đúng "tài khoản bị khoá".
  - **Cửa Google/GitHub**: nhà cung cấp xác nhận người gọi kiểm soát hộp thư đó. Chứng minh này có sẵn ngay, nên được phép tiết lộ ngay (FR-014, FR-060).
  - **Cửa quên mật khẩu**: người gọi không chứng minh được gì — ai cũng gõ được một email. Nên không bao giờ tiết lộ (FR-027, FR-054).

  *Lý do phải viết thành nguyên tắc thay vì xử lý từng cửa: code kế thừa kiểm "bị khoá" **trước** khi so mật khẩu, nên hiện tại chỉ cần gõ email kèm mật khẩu bừa là biết email đó có trong tổ chức hay không. Ba cửa mà xử lý rời rạc thì kiểu rò này sẽ quay lại ở cửa tiếp theo được thêm vào.*
- **FR-009**: Lần đăng nhập thành công đầu tiên của một tài khoản — qua bất kỳ cửa nào — PHẢI chuyển trạng thái tài khoản từ chưa-đăng-nhập sang **đã-kích-hoạt**.

#### Đăng nhập bằng Google / GitHub

- **FR-010**: Hệ thống PHẢI hỗ trợ đăng nhập bằng Google và GitHub thông qua mã uỷ quyền do client gửi lên.
- **FR-011**: Hệ thống PHẢI từ chối địa chỉ chuyển hướng không nằm trong danh sách cho phép, bằng phép so khớp chính xác (không so khớp theo tiền tố), trước khi liên hệ nhà cung cấp.
- **FR-012**: Một người dùng quay lại PHẢI được nhận diện bằng **liên kết tới tài khoản nhà cung cấp**, không phải bằng email. Khi liên kết đã tồn tại, hệ thống KHÔNG được đối chiếu email nữa — đổi email ở phía nhà cung cấp, hoặc mất quyền đọc email, đều không được làm người dùng mất quyền truy cập.
- **FR-013**: Khi chưa có liên kết, hệ thống PHẢI yêu cầu nhà cung cấp trả về một email **đã xác minh**, rồi tìm tài khoản theo email đó. Thiếu email, email sai định dạng, hoặc email chưa xác minh đều PHẢI bị từ chối.
- **FR-014**: Nếu email đó **chưa được admin cấp quyền**, hệ thống PHẢI từ chối với thông báo cho biết email chưa được cấp quyền truy cập, và KHÔNG được tạo tài khoản, KHÔNG được tạo liên kết. Đây là ngoại lệ có chủ đích so với FR-008 và SC-008: người gọi đã chứng minh được quyền kiểm soát hộp thư đó ở phía nhà cung cấp, nên phản hồi này không biến thành công cụ dò email như ở cửa mật khẩu — đổi lại, người dùng hợp lệ biết ngay mình cần liên hệ admin thay vì nghĩ rằng mình bấm nhầm nút.
- **FR-015**: Nếu email đó đã có tài khoản, hệ thống PHẢI gắn liên kết nhà cung cấp vào tài khoản sẵn có rồi cấp phiên. Việc gắn liên kết CHỈ được ghi thêm dữ liệu liên kết; KHÔNG được ghi đè họ tên, email, hay bất kỳ thông tin hồ sơ nào mà người dùng đang có.
- **FR-016**: Mỗi tài khoản chỉ giữ **một liên kết cho mỗi nhà cung cấp**, và mỗi tài khoản nhà cung cấp chỉ liên kết tới **một tài khoản** trong hệ thống. Vi phạm PHẢI bị từ chối với thông báo rõ ràng, không phải lỗi hệ thống.
- **FR-017**: Mọi lệnh gọi tới nhà cung cấp PHẢI có thời hạn chờ hữu hạn, cấu hình được. Lỗi hoặc dữ liệu sai định dạng từ nhà cung cấp PHẢI được chuyển thành phản hồi "dịch vụ tạm thời không khả dụng".
- **FR-060**: Cửa social login có ba kết cục từ chối khác nhau, và thứ tự kiểm tra PHẢI theo đúng danh sách dưới đây — vì thứ tự quyết định thông tin nào rò ra ngoài:
  1. **Tài khoản bị khoá** → thông báo "tài khoản bị khoá". Kiểm tra trước tiên: người này đã từng được cấp quyền, họ cần biết lý do thật thay vì tưởng mình chưa được mời.
  2. **Tài khoản không có vai trò hệ thống hoạt động** → thông báo chung giống tài khoản không tồn tại (FR-019).
  3. **Email chưa được cấp quyền** → thông báo "chưa được cấp quyền truy cập" (FR-014).

  Khi một tài khoản rơi vào nhiều trường hợp cùng lúc, kết cục đầu tiên trong danh sách thắng.

#### Kiểm soát truy cập chung

- **FR-018**: Ba điều kiện sau PHẢI được áp dụng giống hệt nhau ở cả ba cửa đăng nhập: tài khoản chưa bị xoá, tài khoản không bị khoá, và tài khoản có một **vai trò hệ thống** đang hoạt động. *Lưu ý về điều kiện thứ nhất: spec này KHÔNG có thao tác xoá tài khoản — admin chỉ khoá được (FR-030). Điều kiện "chưa bị xoá" tồn tại vì dữ liệu nền đã mang khái niệm xoá mềm và các thao tác ngoài API (script, migration) có thể tạo ra trạng thái đó; mọi truy vấn vẫn phải lọc nó. Nếu sau này cần xoá tài khoản thật thì phải viết thành yêu cầu riêng.*
- **FR-019**: Tài khoản không có vai trò hệ thống hoạt động PHẢI bị từ chối bằng cùng thông báo với tài khoản không tồn tại.
- **FR-020**: Trạng thái **chưa-đăng-nhập** KHÔNG chặn đăng nhập — nó chỉ cho biết người đó chưa từng vào hệ thống.

#### Phiên làm việc

- **FR-021**: Đăng nhập thành công PHẢI cấp một cặp access token / refresh token và ghi nhận phiên kèm user agent và địa chỉ IP gần nhất.
- **FR-022**: Người dùng PHẢI làm mới được phiên bằng refresh token. Mỗi refresh token chỉ dùng được **một lần**; lần làm mới sinh ra cặp token mới và vô hiệu hoá token cũ.
- **FR-023**: **Đăng xuất là đăng xuất khỏi mọi nơi.** Một tài khoản chỉ có **một phiên hoạt động dùng chung** cho mọi trình duyệt và thiết bị: đăng nhập ở nơi mới ghi đè user agent và IP của bản ghi phiên đang có, và đăng xuất ở bất kỳ đâu PHẢI làm mọi nơi khác mất quyền truy cập. Đây là hành vi có chủ đích, không phải lỗi — xem mục Giả định.
- **FR-024**: Refresh token PHẢI nhận được từ body request hoặc từ cookie; thiếu cả hai thì từ chối.
- **FR-051**: Làm mới phiên PHẢI thất bại khi phiên của tài khoản đã bị vô hiệu hoá (do đăng xuất ở nơi khác, do admin thu hồi quyền, hoặc do đặt lại mật khẩu theo FR-053). Một refresh token còn hạn nhưng thuộc phiên đã chết KHÔNG được đổi lấy token mới — nếu không, người gọi nhận về cặp token trông hợp lệ nhưng mọi request sau đó đều bị từ chối, và lỗi thật bị che bởi một phản hồi thành công.

#### Mật khẩu

- **FR-025**: Người dùng đã đăng nhập PHẢI đổi được mật khẩu của mình, với điều kiện nhập đúng mật khẩu hiện tại. Hệ thống KHÔNG bắt buộc đổi mật khẩu tạm ở lần đăng nhập đầu.
- **FR-026**: Người dùng PHẢI tự đặt lại mật khẩu được qua mã OTP gửi về email của chính họ. Mã OTP PHẢI hết hạn sau một khoảng thời gian cấu hình được và PHẢI bị tiêu huỷ ngay sau khi dùng thành công.
- **FR-027**: Yêu cầu OTP cho một email chưa được cấp quyền PHẢI không gửi mã nào đi, và phản hồi PHẢI không cho biết email đó có tồn tại hay không.
- **FR-028**: Admin PHẢI đặt lại được mật khẩu cho bất kỳ tài khoản nào, dùng cho trường hợp người dùng không còn truy cập được email.
- **FR-029**: Mật khẩu PHẢI được lưu dưới dạng băm, không bao giờ lưu hay trả về dạng rõ. Mọi tài khoản do admin tạo đều có mật khẩu — hệ thống không có khái niệm tài khoản "chỉ đăng nhập bằng social".
- **FR-052**: Mật khẩu PHẢI dài tối thiểu **8 ký tự**. Hệ thống KHÔNG áp đặt luật bắt buộc chữ hoa, chữ số hay ký tự đặc biệt — những luật đó đẩy người dùng tới các biến thể dễ đoán mà không tăng độ khó thật. Quy định này áp dụng như nhau cho mật khẩu tạm do admin đặt (FR-002), mật khẩu người dùng tự đổi (FR-025), mật khẩu đặt lại qua OTP (FR-026) và mật khẩu admin đặt lại hộ (FR-028).
- **FR-053**: Đặt lại mật khẩu qua OTP (FR-026) và admin đặt lại mật khẩu hộ (FR-028) PHẢI vô hiệu hoá phiên đang mở của tài khoản đó. Ngược lại, người dùng **tự đổi** mật khẩu khi đang đăng nhập (FR-025) PHẢI giữ nguyên phiên hiện tại. Lý do: hai luồng đầu là cách giành lại tài khoản khi nghi bị chiếm, nên phải đẩy kẻ đang chiếm ra; luồng thứ ba là thao tác thường ngày, không có lý do bắt đăng nhập lại. Quy tắc này áp dụng theo **luồng được dùng**, không theo người dùng: một admin dùng chức năng "đặt lại mật khẩu hộ" lên chính tài khoản mình cũng sẽ mất phiên hiện tại — muốn giữ phiên thì phải dùng chức năng tự đổi mật khẩu.
- **FR-054**: Tài khoản **bị khoá** yêu cầu OTP đặt lại mật khẩu PHẢI không nhận được mã nào, và phản hồi PHẢI giống hệt trường hợp email chưa được cấp quyền (FR-027). Người đã bị thu hồi quyền không được dùng luồng quên mật khẩu để dò xem tài khoản của mình còn tồn tại hay không.
- **FR-055**: Mọi mã OTP đang chờ của một tài khoản PHẢI bị tiêu huỷ khi admin thu hồi quyền (FR-030) hoặc khi mật khẩu được đặt lại bằng bất kỳ luồng nào. Một mã phát trước đó không được dùng để đặt lại mật khẩu sau khi tài khoản đã bị khoá.

#### Chống dò (brute force)

- **FR-056**: Mỗi mã OTP PHẢI có **giới hạn số lần nhập sai**. Vượt giới hạn thì mã bị tiêu huỷ ngay và người dùng phải yêu cầu mã mới; đếm lại từ đầu cho mã mới. Giới hạn PHẢI cấu hình được. *Lý do, có số liệu: mã 6 chữ số chỉ có 1.000.000 tổ hợp. Với hạn mặc định 5 phút và không có giới hạn nào, kẻ tấn công biết một email hợp lệ và bắn 1.000 yêu cầu/giây thử được khoảng 300.000 mã trong một cửa sổ — tức khoảng 26% cơ hội mỗi lần, và lặp lại được vô hạn. Không có giới hạn này thì FR-026 là một cửa hậu vào mọi tài khoản.*
- **FR-057**: Đăng nhập sai mật khẩu nhiều lần liên tiếp PHẢI bị làm chậm dần, tính theo **cả email lẫn địa chỉ IP** để một bên không né được bằng cách đổi bên kia. Người dùng hợp lệ gõ sai một hai lần KHÔNG được cảm nhận thấy độ trễ này.
- **FR-057a**: Cơ chế ở FR-057 PHẢI là **làm chậm, không phải khoá tài khoản**. Người lạ cố tình gõ sai mật khẩu của `an@cty.com` hàng nghìn lần KHÔNG được làm `an@cty.com` mất khả năng đăng nhập từ máy của chính họ. Nếu không có ràng buộc này, chính cơ chế chống dò trở thành công cụ để khoá người khác ra khỏi hệ thống.
- **FR-058**: Yêu cầu gửi OTP PHẢI bị giới hạn tần suất theo email và theo IP, để luồng quên mật khẩu không trở thành công cụ gửi thư rác tới hộp thư của người khác.
- **FR-059**: Khi một yêu cầu bị chặn vì các giới hạn trên, phản hồi PHẢI không tiết lộ thêm thông tin nào về sự tồn tại của tài khoản — giữ đúng nguyên tắc ở FR-008 và FR-027.

#### Thu hồi và khôi phục

- **FR-030**: Admin PHẢI thu hồi được quyền truy cập của một tài khoản bằng cách đánh dấu tài khoản bị khoá.
- **FR-031**: Thu hồi PHẢI đồng thời vô hiệu hoá **toàn bộ** refresh token của tài khoản đó và đánh dấu phiên dùng chung của họ (FR-023) không còn hoạt động, để mọi nơi đang đăng nhập mất quyền ngay chứ không chờ token hết hạn.
- **FR-032**: Tài khoản bị khoá PHẢI bị từ chối ở mọi request cần xác thực, kể cả khi access token của họ còn trong thời hạn.
- **FR-033**: Thu hồi KHÔNG được xoá các liên kết Google/GitHub, để khi khôi phục người dùng đăng nhập lại được bằng cùng tài khoản nhà cung cấp cũ.
- **FR-034**: Admin PHẢI khôi phục được quyền cho tài khoản đã bị khoá.
- **FR-035**: Hệ thống PHẢI từ chối khi admin tự thu hồi quyền của chính mình, và PHẢI từ chối mọi thao tác thu hồi hay hạ vai trò khiến Organization không còn admin nào đang hoạt động. **"Admin đang hoạt động"** ở đây nghĩa là: tài khoản mang vai trò `ADMIN`, chưa bị xoá, **không bị khoá**, và vai trò đó đang ở trạng thái hoạt động — trạng thái *chưa-đăng-nhập* **vẫn tính là đang hoạt động**. Nghĩa là một admin do admin khác vừa tạo và chưa từng đăng nhập đã đủ để coi là người kế nhiệm hợp lệ. Lựa chọn này có đánh đổi: nếu admin duy nhất còn lại chưa từng đăng nhập và mật khẩu tạm của họ đã thất lạc, Organization có thể rơi vào trạng thái không ai vào được bằng quyền admin, và phải khôi phục bằng script seed.

#### Quản trị người dùng

- **FR-036**: Admin PHẢI xem được danh sách tài khoản có phân trang, lọc theo trạng thái, và tìm kiếm theo email / username / họ tên.
- **FR-037**: Admin PHẢI xem được chi tiết một tài khoản, gồm vai trò và danh sách nhà cung cấp đã liên kết.
- **FR-038**: Admin PHẢI đổi được vai trò của một tài khoản. Vai trò mới PHẢI có hiệu lực ở request kế tiếp của người đó, không bắt họ đăng nhập lại.
- **FR-039**: Mọi endpoint quản trị PHẢI từ chối người dùng không có quyền tương ứng.

#### Ràng buộc nền tảng (theo Constitution)

- **FR-040**: Mọi route mới PHẢI có bản ghi Permission tương ứng, được bổ sung trong cùng PR; sau khi seed, cache role-permission PHẢI được xoá. *(Nguyên tắc II — thiếu bước này thì guard trả 403 cho mọi người, kể cả admin.)*
- **FR-041**: Mọi thay đổi schema dữ liệu PHẢI đi kèm migration file trong cùng PR và áp dụng sạch được trên database rỗng. *(Nguyên tắc III)*
- **FR-042**: Mọi biến môi trường mới (thông tin client của Google/GitHub, danh sách địa chỉ chuyển hướng cho phép, thời hạn chờ gọi nhà cung cấp) PHẢI đi qua schema cấu hình, và app PHẢI từ chối khởi động khi cấu hình không hợp lệ — ví dụ khai client id mà thiếu client secret, hoặc bật social login mà danh sách địa chỉ chuyển hướng rỗng. *(Nguyên tắc I)*

#### Organization (chuẩn bị cho nhiều tổ chức)

- **FR-043**: Organization PHẢI là một thực thể dữ liệu thật ngay từ feature này, không phải khái niệm ngầm. Mọi tài khoản PHẢI thuộc về đúng một Organization.
- **FR-044**: Tính duy nhất của email và của username PHẢI được xác định **trong phạm vi một Organization**, không phải toàn hệ thống. Cùng một địa chỉ email có thể thuộc về hai tài khoản ở hai Organization khác nhau.
- **FR-045**: Liên kết tới một tài khoản Google/GitHub cũng PHẢI duy nhất trong phạm vi Organization: cùng một tài khoản Google có thể đăng nhập vào hai Organization bằng hai tài khoản riêng biệt.
- **FR-046**: Chừng nào hệ thống còn đúng một Organization, mọi luồng đăng nhập PHẢI tự xác định Organization đó mà KHÔNG bắt người dùng chọn hay nhập thêm thông tin. Cơ chế chọn Organization khi có nhiều hơn một (tên miền phụ, tham số, trang chọn) nằm ngoài phạm vi spec này.
- **FR-046a**: Nếu dữ liệu thực tế có **nhiều hơn một** Organization — do script, migration hay thao tác ngoài API tạo ra — hệ thống PHẢI **thất bại rõ ràng** thay vì tự chọn một cái. Không được lặng lẽ lấy Organization đầu tiên tìm thấy: thứ tự trả về của cơ sở dữ liệu không xác định, nên cùng một người có thể bị đưa vào hai tổ chức khác nhau ở hai lần đăng nhập, và lỗi đó rất khó phát hiện. Đây là điều kiện biên của việc "dựng sẵn tầng dữ liệu cho nhiều tổ chức nhưng chưa xây tầng định tuyến".
- **FR-047**: Mọi thao tác quản trị tài khoản trong spec này PHẢI bị giới hạn trong Organization của admin đang thao tác. Admin không được nhìn thấy hay tác động lên tài khoản thuộc Organization khác. Organization này PHẢI được suy ra từ **bản ghi tài khoản của chính admin đang đăng nhập**, không phải từ access token và không phải từ tham số do client gửi lên — token hiện chỉ mang định danh người dùng và thiết bị, và spec này cố ý không thêm thông tin Organization vào token (xem FR-046). Hệ quả: đổi Organization của một tài khoản có hiệu lực ngay ở request kế tiếp, giống cơ chế đổi vai trò ở FR-038.

#### Ranh giới với tầng contextual role

- **FR-048**: Quyền đăng nhập PHẢI phụ thuộc **duy nhất** vào vai trò hệ thống. Tư cách thành viên của một Team, Project hay Test Session KHÔNG được là điều kiện để đăng nhập — một TESTER chưa thuộc Team nào vẫn phải vào được hệ thống.
- **FR-049**: Contextual role (Team Manager/Member, Project Assignee/Collaborator, Execution Assignee) KHÔNG được lưu dưới dạng gán-vai-trò-hệ-thống cho người dùng, và KHÔNG được phân giải qua cache quyền-theo-vai-trò. Lý do đã kiểm chứng trên code hiện tại: guard **gộp** quyền của mọi vai trò mà người dùng đang có, nên một bản ghi "Manager của Team A" sẽ cấp quyền manager cho cả request nhắm vào Team B; và cache được đánh khoá theo định danh vai trò, không có chỗ để biểu diễn "của Team nào".
- **FR-050**: Mỗi tài khoản PHẢI có đúng một vai trò hệ thống tại mọi thời điểm. Thao tác đổi vai trò (FR-038) là **thay thế**, không phải thêm vào. Nếu dữ liệu cũ để lại một tài khoản mang nhiều vai trò hệ thống, hệ thống PHẢI xử lý theo hướng **an toàn nhất**: quyền hiệu lực là giao của các vai trò đó chứ không phải hợp, và tài khoản PHẢI hiện ra trong danh sách quản trị như một trường hợp cần admin sửa. KHÔNG được âm thầm chọn vai trò đầu tiên tìm thấy — thứ tự trả về của cơ sở dữ liệu không xác định, nên cùng một tài khoản có thể nhận quyền khác nhau giữa hai request.

### Key Entities *(include if feature involves data)*

- **Tài khoản (User)**: một người có quyền truy cập tổ chức. Mang email (định danh đăng nhập, không phân biệt hoa thường), username, mật khẩu đã băm, và trạng thái thuộc một trong ba giá trị: *chưa-đăng-nhập*, *đã-kích-hoạt*, *bị-khoá*.
- **Hồ sơ (Profile)**: họ tên và thông tin cá nhân gắn với tài khoản. Tạo cùng lúc với tài khoản; social login không bao giờ ghi đè.
- **Liên kết nhà cung cấp (UserIdentity)**: nối một tài khoản với một tài khoản Google hoặc GitHub. Cặp (nhà cung cấp, định danh người dùng ở nhà cung cấp) là thứ nhận diện người dùng quay lại — không phải email. Mỗi tài khoản giữ tối đa một liên kết cho mỗi nhà cung cấp.
- **Organization**: tổ chức sở hữu tài khoản, Team, Project và toàn bộ tài sản kiểm thử. Hiện có đúng một bản ghi, nhưng là thực thể thật để tính duy nhất của email/username và mọi truy vấn quản trị đều neo vào nó.
- **Vai trò hệ thống (Role) và gán vai trò (UserRole)**: hai vai trò — **ADMIN** (Company Admin) và **TESTER**. Tài khoản mới nhận `TESTER`. Mỗi tài khoản có đúng một vai trò hệ thống; vai trò bị vô hiệu hoá chặn đăng nhập.
- **Quyền (Permission) và gán quyền cho vai trò (RolePermission)**: ánh xạ route → vai trò hệ thống, quyết định *loại* endpoint nào mỗi vai trò gọi được. Không mang thông tin về đối tượng cụ thể — việc đó thuộc tầng contextual role.
- **Thiết bị (Device)**: nơi một phiên được mở, kèm user agent và IP. Bị đánh dấu không hoạt động khi đăng xuất hoặc khi admin thu hồi quyền.
- **Refresh token**: chứng từ làm mới phiên, dùng một lần, gắn với một tài khoản và một thiết bị.
- **Mã xác thực (VerificationCode)**: mã OTP dùng một lần cho luồng quên mật khẩu, có thời hạn.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% nỗ lực đăng nhập bằng email chưa được admin cấp quyền đều bị từ chối, và số tài khoản trong hệ thống sau các nỗ lực đó không thay đổi — đúng với cả ba cửa: mật khẩu, Google, GitHub.
- **SC-002**: Không tồn tại đường nào tạo được tài khoản ngoài thao tác của admin. Kiểm chứng bằng cách liệt kê toàn bộ endpoint công khai và xác nhận không endpoint nào ghi ra tài khoản mới.
- **SC-003**: Sau khi admin thu hồi quyền, request cần xác thực tiếp theo của người đó bị từ chối, không cần chờ access token hết hạn.
- **SC-004**: Một người được admin cấp quyền đăng nhập thành công ở lần thử đầu tiên bằng cả ba cửa, mỗi cửa không quá một bước nhập liệu ngoài thao tác xác thực của nhà cung cấp.
- **SC-005**: Người dùng đã liên kết Google/GitHub vẫn đăng nhập được sau khi đổi email ở phía nhà cung cấp, chứng minh liên kết chứ không phải email là thứ nhận diện họ.
- **SC-006**: Khi nhà cung cấp không phản hồi, request đăng nhập social kết thúc trong thời hạn chờ đã cấu hình với thông báo "dịch vụ tạm thời không khả dụng", không bao giờ treo vô hạn.
- **SC-007**: Admin xác định được ai chưa từng đăng nhập chỉ bằng danh sách tài khoản, không cần tra cứu dữ liệu khác.
- **SC-008**: Phản hồi của cửa đăng nhập bằng mật khẩu và của luồng quên mật khẩu không cho phép phân biệt "email tồn tại" với "email không tồn tại". Cửa social login được miễn trừ có chủ đích theo FR-014.
- **SC-009**: Thêm một Organization thứ hai và cấp quyền cho một người có cùng địa chỉ email với người ở Organization thứ nhất — thao tác thành công và hai tài khoản tồn tại độc lập, không cần thay đổi gì ở tầng dữ liệu. (Việc *đăng nhập* vào Organization thứ hai vẫn nằm ngoài phạm vi.)
- **SC-010**: Một TESTER chưa thuộc Team nào vẫn đăng nhập được và dùng được mọi chức năng mà vai trò TESTER được phép — chứng minh tầng 1 không phụ thuộc tầng 2.
- **SC-011**: Mỗi tài khoản có đúng một vai trò hệ thống, và không vai trò hệ thống nào gắn với một Team, Project hay Test Session cụ thể.

Các mốc định lượng:

- **SC-012**: Admin hoàn tất việc cấp quyền cho một người mới trong dưới **1 phút**, tính từ lúc mở màn hình tới lúc tài khoản sẵn sàng đăng nhập.
- **SC-013**: Danh sách tài khoản trả kết quả trong dưới **2 giây** ở quy mô **1.000 tài khoản** trong một Organization, với bất kỳ tổ hợp lọc và tìm kiếm nào.
- **SC-014**: Đăng nhập bằng mật khẩu hoàn tất trong dưới **2 giây**; đăng nhập bằng Google/GitHub hoàn tất trong dưới **5 giây** khi nhà cung cấp phản hồi bình thường.
- **SC-015**: Thao tác thu hồi quyền có hiệu lực trong dưới **5 giây** kể từ lúc admin xác nhận, đo bằng thời điểm request kế tiếp của người bị thu hồi bắt đầu bị từ chối.
- **SC-016**: Một chiến dịch dò OTP bắn **100.000 mã sai** vào một email hợp lệ không đặt lại được mật khẩu của tài khoản đó, và không làm chậm đáng kể trải nghiệm của người dùng hợp lệ khác.
- **SC-017**: Sau khi đặt lại mật khẩu qua OTP hoặc admin đặt lại hộ, mọi phiên đang mở trước đó không gọi được API cần xác thực nữa, và refresh token cũ không đổi được lấy token mới.
- **SC-018**: Người dùng hợp lệ gõ sai mật khẩu **2 lần** rồi gõ đúng vẫn đăng nhập được mà không bị chặn hay phải chờ.

## Assumptions

- **Quy mô**: một Organization đang hoạt động, quy mô dự kiến hàng chục đến hàng trăm tài khoản. SC-013 đo ở mức **1.000 tài khoản** một cách có chủ đích — lấy dư địa gấp vài lần quy mô dự kiến để hiệu năng không phải xem lại ngay khi tổ chức lớn lên. Admin thao tác từng tài khoản một — chưa cần nhập hàng loạt hay cấp quyền theo tên miền (`*@cty.com`).
- **Một phiên dùng chung cho mỗi tài khoản — quyết định đã chốt, không phải sơ suất**: hệ thống giữ đúng **một bản ghi phiên cho mỗi tài khoản**, kế thừa nguyên hành vi của a2matex-be. Hệ quả cần nói thẳng: đăng nhập ở máy thứ hai ghi đè user agent và IP của bản ghi đang có, và **đăng xuất ở bất kỳ máy nào làm mọi máy còn lại mất quyền truy cập**. Khi được hỏi, chủ repo chọn giữ nguyên hành vi này thay vì tách phiên theo từng thiết bị. Mặt được: FR-031 (thu hồi quyền giết mọi phiên) trở thành hệ quả tự nhiên chứ không phải năng lực phải xây thêm. Mặt mất: người dùng hai máy sẽ thấy khó hiểu, và bản ghi phiên không bao giờ cho biết tài khoản đang mở ở những đâu — nên màn hình "quản lý thiết bị" là bất khả thi chừng nào mô hình này còn giữ. Nếu sau này muốn phiên độc lập theo thiết bị, đó là thay đổi hành vi có thể quan sát được và phải viết thành spec riêng.
- **Trạng thái tài khoản**: tận dụng ba trạng thái sẵn có trong schema. *chưa-đăng-nhập* ↔ `INACTIVE`, *đã-kích-hoạt* ↔ `ACTIVE`, *bị-khoá* ↔ `BANNED`. Không thêm trạng thái mới.
- **Khôi phục sau thu hồi**: tài khoản được khôi phục về trạng thái *đã-kích-hoạt*, kể cả khi trước đó chưa từng đăng nhập. Thông tin "chưa từng đăng nhập" không được giữ xuyên qua lần khoá; nếu sau này cần, có thể suy ra từ dữ liệu thiết bị.
- **Mật khẩu tạm**: admin tự chuyển cho người dùng qua kênh nội bộ. Người dùng được khuyến nghị đổi nhưng hệ thống không cưỡng chế (quyết định đã chốt), nên mật khẩu admin biết có thể tồn tại lâu — chấp nhận rủi ro này ở quy mô một tổ chức.
- **Đổi tên vai trò**: `CUSTOMER` trong code hiện tại được đổi tên thành `TESTER`. Đây là đổi tên thuần tuý, không thêm khái niệm mới; mọi nơi tham chiếu tới vai trò này (seed vai trò, seed quyền, repository dùng chung — kể cả hàm kiểm tra "có phải customer đang hoạt động không") đổi theo trong cùng PR.
- **Một vai trò hệ thống mỗi người (FR-050)**: repo hiện có một điểm không nhất quán cần dọn trong feature này — guard phân giải quyền bằng cách **gộp** mọi vai trò đang hoạt động của người dùng, trong khi repository dùng chung lại chỉ lấy **một** vai trò rồi bỏ qua phần còn lại. Với mô hình một-vai-trò-hệ-thống, hai cách hiểu này cho cùng kết quả; nhưng khi tầng contextual role xuất hiện, ai đó sẽ với tay vào đúng phương thức đó và nhận kết quả sai. Chốt một cách hiểu duy nhất ngay bây giờ.
- **Ràng buộc duy nhất cho email và username — việc của feature này**: đã kiểm chứng rằng migration khởi tạo của repo nền **không tạo** index duy nhất nào trên `User.email` hay `User.username` (chỉ có index cho Profile, UserIdentity, VerificationCode, RefreshToken, Permission, RolePermission). Trong khi đó schema lại mô tả `User` là bảng có expression index. Vì vậy migration của feature này PHẢI tạo chúng — và theo FR-044, phải tạo ở dạng **có Organization**: duy nhất trên `(organizationId, lower(email))` lọc `deletedAt IS NULL`, và duy nhất trên `(organizationId, username)`. Thiếu hai index đó thì FR-004 chỉ là kiểm tra ở tầng ứng dụng — hai request song song vẫn tạo được hai tài khoản cùng email — và FR-007 mất index mà phép so khớp `lower(email) = lower(?)` cần để không phải quét toàn bảng.
- **Liên kết nhà cung cấp có hai ràng buộc duy nhất riêng biệt, đừng nhầm làm một**:
  1. *Một liên kết cho mỗi nhà cung cấp trên mỗi tài khoản* — `(tài khoản, nhà cung cấp)`. Đây là thứ bảo đảm Story 3 kịch bản 6 (không gắn được tài khoản Google thứ hai vào cùng một người). Schema đã có, **giữ nguyên**.
  2. *Một tài khoản nhà cung cấp chỉ trỏ tới một tài khoản hệ thống* — `(nhà cung cấp, định danh người dùng ở nhà cung cấp)`. Schema hiện khai báo ràng buộc này trên **toàn hệ thống**; theo FR-045 nó PHẢI được đưa về phạm vi Organization. Với một Organization duy nhất hành vi không đổi, nhưng nếu để nguyên thì tài khoản Google thứ hai ở Organization thứ hai sẽ bị chặn, và sửa sau đó là migration trên bảng đã có dữ liệu thật.
- **Mã xác thực cũng phải neo theo Organization — bảng duy nhất còn khoá trên email trần**: `VerificationCode` hiện khoá duy nhất trên `(email, loại mã)` và **không mang `organizationId` lẫn `userId`**; thao tác tạo mã là một phép ghi-đè theo đúng cặp khoá đó. Theo FR-044, cùng một địa chỉ email có thể thuộc hai tài khoản ở hai Organization — nên hai người sẽ **dùng chung một dòng mã OTP**: yêu cầu đặt lại mật khẩu của người này ghi đè mã của người kia, và bước tra cứu tài khoản sau đó không có gì để phân biệt hai người. Điều này phá thẳng SC-009 ("hai tài khoản tồn tại độc lập"). Khoá duy nhất PHẢI thành `(organizationId, email, loại mã)`, làm trong cùng migration với hai ràng buộc ở trên. *Đã soát các bảng còn lại: `Device`, `RefreshToken` và `Profile` đều neo vào Organization gián tiếp qua tài khoản, nên `VerificationCode` là trường hợp cuối cùng của loại lỗi này.*
- **"Thiết kế sẵn cho nhiều Organization" nghĩa là tầng dữ liệu, không phải tầng định tuyến**: bảng Organization và các ràng buộc có `organizationId` được dựng ngay vì rất khó retrofit. Ngược lại, chọn Organization khi đăng nhập, tên miền phụ cho từng tổ chức, và việc một người có tài khoản ở nhiều tổ chức đều **không** được xây trong spec này (FR-046). Đây là đánh đổi có chủ đích với Nguyên tắc VI của constitution: chấp nhận một chút cấu trúc thừa ở chỗ đắt-nếu-sửa-sau, và từ chối mọi thứ thừa ở chỗ rẻ-nếu-làm-sau.
- **Mật khẩu luôn tồn tại nhưng cột vẫn cho phép rỗng**: FR-029 được bảo đảm ở bước tạo tài khoản (admin bắt buộc nhập mật khẩu tạm), không bằng ràng buộc NOT NULL. Cột `User.password` giữ nguyên dạng cho phép rỗng để không kéo theo một migration đổi kiểu cột ngoài phạm vi — nhưng mọi luồng tạo tài khoản trong feature này đều ghi mật khẩu đã băm, nên không còn tài khoản nào ở trạng thái "chỉ đăng nhập bằng social".
- **Ngăn mất admin**: luôn phải còn ít nhất một admin đang hoạt động trong mỗi Organization.
- **Seed phải tạo cả Organization đầu tiên**: script seed hiện tạo admin đầu tiên từ biến môi trường và **không biết gì về Organization** — điều đó không còn đủ khi FR-043 bắt mọi tài khoản phải thuộc đúng một Organization. Seed PHẢI tạo Organization khởi đầu (tên lấy từ biến môi trường, có giá trị mặc định) rồi gắn admin đầu tiên vào đó, trong cùng một thao tác và cùng PR. Thiếu bước này thì seed hỏng ngay ở lần chạy đầu trên database rỗng.
- **Frontend**: client chịu trách nhiệm đưa người dùng tới trang uỷ quyền của Google/GitHub và gửi mã uỷ quyền về backend. Backend không phát sinh URL uỷ quyền trong phạm vi này.
- **Hạ tầng sẵn có**: gửi email (cho OTP), cache Redis (cho quyền theo vai trò), và cơ chế băm mật khẩu đã có trong repo và được dùng lại nguyên trạng.

### Tái sử dụng từ a2matex-be

Repo này là bản nền của `a2matex-be` đã lược hết feature module. Phần auth bên đó được mang
sang và sửa theo hướng mới ở mức sau — chi tiết từng file thuộc về `/speckit-plan`:

| Phần | Xử lý |
| --- | --- |
| Làm mới phiên, đăng xuất | Giữ khung, **thêm hai năng lực chưa có**: (1) vô hiệu hoá **toàn bộ** refresh token của một tài khoản trong một thao tác — code cũ chỉ xoá được từng dòng theo id/token, nên FR-031 và FR-053 không port được mà phải viết mới; (2) chặn làm mới phiên khi phiên đã chết (FR-051) — code cũ vẫn cấp token mới cho một phiên đã bị vô hiệu hoá |
| Đăng nhập mật khẩu | Giữ, sửa định danh đăng nhập thành email-only, **và gộp thông báo lỗi**: code cũ trả hai lỗi khác nhau cho "không tìm thấy tài khoản" và "sai mật khẩu" — tức là đang để lộ email nào tồn tại, trái FR-008 |
| Quên mật khẩu / gửi OTP | Giữ, **sửa phản hồi khi email không tồn tại**: code cũ báo thẳng "không tìm thấy email", trái FR-027 |
| Client Google / GitHub, chuẩn hoá danh tính nhà cung cấp | Giữ gần như nguyên trạng |
| Nhận diện qua liên kết nhà cung cấp, gắn liên kết vào tài khoản sẵn có | Giữ — đây chính là cơ chế thực thi invite-only |
| Tự tạo tài khoản khi social login lần đầu, sinh username tự động và vòng thử lại khi trùng | **Bỏ** — thay bằng từ chối khi email chưa được cấp quyền |
| Đăng ký công khai và OTP loại đăng ký | **Bỏ** |
| Nhánh xử lý "tài khoản không có mật khẩu" | **Bỏ** — mọi tài khoản đều có mật khẩu |
| Quản trị người dùng (danh sách, chi tiết, đổi trạng thái) | Giữ làm nền, bổ sung tạo tài khoản, đặt lại mật khẩu, đổi vai trò; mọi truy vấn thêm điều kiện theo Organization |
| Vai trò `CUSTOMER` và các điểm tham chiếu tới nó | Đổi tên thành `TESTER` — xem mục Giả định |
| Module `Entitlement` | **Không dùng lại** — trùng tên nhưng khác khái niệm, xem Out of Scope |

Ba lưu ý đã kiểm chứng trên repo này, cần tôn trọng khi triển khai:

- Thư viện xử lý ngày tháng mà service auth cũ dùng **không có** trong danh sách phụ thuộc ở đây (Nguyên tắc VI — không thêm phụ thuộc mới chỉ để cộng mili giây vào một mốc thời gian).
- Hai ngoại lệ "tài khoản bị khoá" và "truy cập không hợp lệ" **đã tồn tại** trong tầng dùng chung, nên module auth không được định nghĩa lại.
- Model của liên kết nhà cung cấp **chưa được mang sang** repo này (bảng đã có trong schema, nhưng file entity tương ứng thì chưa), trong khi repository auth cũ có tham chiếu tới nó.

## Out of Scope

- Đăng ký công khai dưới mọi hình thức.
- Cấp quyền theo tên miền email (`*@cty.com`) và nhập danh sách email hàng loạt.
- Xác thực hai lớp (2FA), đăng nhập một lần cấp doanh nghiệp (SAML/OIDC nội bộ), magic link.
- Quản lý chi tiết Permission và RolePermission qua API (tạo vai trò hệ thống mới, gán quyền cho vai trò). Phạm vi này chỉ đổi vai trò của một tài khoản giữa `ADMIN` và `TESTER`.
- **Toàn bộ tầng contextual role**: Team và thành viên Team, chỉ định Team Manager, Project và người chịu trách nhiệm/cộng tác viên Project, Test Session và người được giao thực thi. Spec này chỉ ghi ranh giới (FR-048 → FR-050), không định nghĩa bảng nào trong số đó.
- Các trách nhiệm còn lại của Company Admin nêu ở mục Bối cảnh: quản lý ứng dụng, môi trường kiểm thử, Runner, thiết bị và tài khoản test; quota và giới hạn thực thi đồng thời; chính sách lưu trữ và audit; báo cáo toàn doanh nghiệp; chuyển giao quyền khi nhân viên nghỉ việc.
- Chọn Organization khi đăng nhập, tên miền phụ riêng cho từng Organization, và việc một người giữ tài khoản ở nhiều Organization cùng lúc (xem FR-046).
- **Entitlement theo Team** — lưu ý trùng tên: a2matex-be có sẵn một module `Entitlement`, nhưng ở đó nó là giấy phép sử dụng sản phẩm trong mô hình marketplace, gắn với đơn hàng và sản phẩm. Entitlement trong bối cảnh mới (admin cấp liên Team, Manager cấp trong Team, Member truy cập release theo entitlement) là **khái niệm khác hẳn**, không phải thứ mang sang được bằng cách trùng tên. Thuộc spec sau.
- Cho phép người dùng tự huỷ liên kết Google/GitHub.
- Đổi email của một tài khoản sau khi đã tạo.
- Phiên độc lập theo từng thiết bị và màn hình quản lý thiết bị cho người dùng cuối — bất khả thi với mô hình một-phiên-dùng-chung đã chốt (xem Giả định).
- Nhật ký kiểm toán cho thao tác quản trị.
- **Tạo, sửa, xoá Organization qua API**: Organization khởi đầu do script seed tạo (xem Giả định), và spec này không có thao tác nào tạo thêm. Trách nhiệm "quản lý Organization" của Company Admin nêu ở mục Bối cảnh thuộc feature sau — cùng với cơ chế chọn Organization khi đăng nhập mà nó phụ thuộc vào.
- Xoá tài khoản (kể cả xoá mềm). Admin chỉ khoá và khôi phục được — xem ghi chú ở FR-018.
