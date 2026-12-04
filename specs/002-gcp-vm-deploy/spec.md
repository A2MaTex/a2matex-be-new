# Feature Specification: Triển khai lên VM Google Cloud riêng

**Feature Branch**: `002-gcp-vm-deploy` *(chưa tạo)*

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "Triển khai a2matex-be-new lên một VM Google Cloud riêng, tách hoàn toàn khỏi a2matex-be."

## Bối cảnh

Repo này tách ra từ `a2matex-be` và **mang theo nguyên bộ cấu hình triển khai của nó**:
thư mục `deploy/`, script chạy trên máy đích, và workflow CI. Thuận lợi là không phải dựng
lại từ đầu. Rủi ro là toàn bộ cấu hình đó vẫn **trỏ về máy production đang sống của
`a2matex-be`**.

Đây không phải suy đoán — comment ngay đầu workflow đã ghi rõ, và job triển khai chạy một
lệnh đồng bộ có **xoá file thừa ở đích**. Nếu thông tin kết nối máy đích là bí mật cấp tổ
chức thì repo này thừa hưởng chúng, và một lần bấm "chạy workflow" sẽ xoá file trên backend
đang phục vụ người dùng thật. Trigger tự động đã bị gỡ có chủ đích vì lý do đó.

Vậy nên feature này có **hai mục tiêu ngang nhau**, không phải một:

1. Đưa hệ thống lên một máy riêng, chạy được và tự động hoá được.
2. Làm cho việc triển khai nhầm sang máy của `a2matex-be` trở nên **bất khả thi**, không
   phải chỉ "nhớ đừng bấm".

Mục tiêu thứ hai dễ bị bỏ quên vì nó không tạo ra tính năng nào nhìn thấy được. Nhưng nó là
thứ duy nhất ngăn một sự cố không thể hoàn tác.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dựng máy và đưa hệ thống lên lần đầu (Priority: P1)

Người vận hành tạo một máy ảo mới trong một dự án đám mây riêng, trỏ tên miền về nó, nạp các
giá trị cấu hình, rồi chạy triển khai lần đầu bằng tay. Hệ thống lên, phục vụ qua HTTPS, và
tài khoản quản trị đầu tiên đăng nhập được.

**Why this priority**: Không có nó thì không có gì để vận hành. Mọi story còn lại đều giả
định máy đã tồn tại.

**Independent Test**: Sau khi hoàn tất, gọi endpoint kiểm tra sức khoẻ qua tên miền bằng
HTTPS và nhận phản hồi thành công; đăng nhập bằng tài khoản quản trị do bước khởi tạo dữ
liệu tạo ra.

**Acceptance Scenarios**:

1. **Given** dự án đám mây mới đã bật thanh toán, **When** người vận hành chạy trình tự dựng máy, **Then** tồn tại một máy ảo có địa chỉ IP **tĩnh**, và cổng web đã mở ở tường lửa mức mạng.
2. **Given** máy đã có IP tĩnh, **When** bản ghi tên miền trỏ về IP đó và triển khai chạy, **Then** hệ thống phục vụ qua HTTPS với chứng chỉ hợp lệ, tự động gia hạn.
3. **Given** tệp cấu hình trên máy vẫn còn giá trị giữ chỗ chưa điền, **When** triển khai chạy, **Then** nó **dừng lại trước khi thay đổi bất cứ thứ gì** và nêu rõ giá trị nào còn thiếu.
4. **Given** triển khai vừa xong, **When** người vận hành chạy bước khởi tạo dữ liệu, **Then** tồn tại đúng một tổ chức, hai vai trò hệ thống, và một tài khoản quản trị đăng nhập được.

---

### User Story 2 - Không thể triển khai nhầm sang máy của a2matex-be (Priority: P1)

Người vận hành — hoặc một quy trình tự động — cố chạy triển khai trong khi cấu hình vẫn trỏ
về máy cũ. Hệ thống từ chối trước khi chạm vào máy đó.

**Why this priority**: Ngang với Story 1. Triển khai nhầm là sự cố **không hoàn tác được**
trên một hệ thống đang phục vụ người dùng thật, và cửa sổ nguy hiểm đang mở ngay lúc này.

**Independent Test**: Trỏ cấu hình về một máy không thuộc hệ thống này rồi chạy triển khai →
bị từ chối, và **không lệnh nào được thực thi trên máy đó**.

**Acceptance Scenarios**:

1. **Given** thông tin kết nối vẫn là của máy `a2matex-be`, **When** triển khai chạy, **Then** nó dừng ở bước kiểm tra và không gửi lệnh nào tới máy đích.
2. **Given** máy đích đúng nhưng thư mục cài đặt bị cấu hình sai, **When** triển khai chạy, **Then** nó dừng lại thay vì tạo mới thư mục rồi đồng bộ vào đó.
3. **Given** bí mật cấp tổ chức vẫn tồn tại, **When** repo này chạy triển khai, **Then** giá trị của repo được dùng, không phải giá trị thừa hưởng.
4. **Given** lệnh đồng bộ có xoá file thừa, **When** nó chạy, **Then** phạm vi xoá chỉ nằm trong thư mục của hệ thống này.

---

### User Story 3 - Triển khai tự động khi có thay đổi (Priority: P2)

Sau khi lần triển khai thủ công đầu tiên thành công, người vận hành bật chế độ tự động: mỗi
lần nhánh triển khai nhận thay đổi, hệ thống tự kiểm tra chất lượng, dựng ảnh, và đưa lên
máy.

**Why this priority**: Hệ thống vận hành được mà không có nó — chỉ là mỗi lần phải làm tay.
Bật tự động **trước khi** chứng minh được máy đích đúng thì lặp lại chính rủi ro ở Story 2.

**Independent Test**: Đẩy một thay đổi nhỏ lên nhánh triển khai → quy trình chạy, và phiên
bản mới phục vụ sau vài phút.

**Acceptance Scenarios**:

1. **Given** cổng chất lượng thất bại, **When** quy trình chạy, **Then** nó dừng và **không ảnh gì được đẩy lên kho ảnh**.
2. **Given** hai thay đổi được đẩy lên gần nhau, **When** cả hai kích hoạt triển khai, **Then** chúng chạy lần lượt, không giẫm lên nhau.
3. **Given** triển khai đang chạy, **When** có người gọi API, **Then** yêu cầu được giữ lại trong thời gian ngắn thay vì nhận lỗi cổng.

---

### User Story 4 - Quay lui khi bản mới hỏng (Priority: P2)

Bản vừa lên có lỗi. Người vận hành quay về bản trước đó mà không cần dựng lại ảnh.

**Why this priority**: Triển khai được mà không quay lui được là một chiều. Nhưng nó chỉ cần
đến sau khi đã có ít nhất hai bản.

**Independent Test**: Triển khai bản A, rồi bản B, rồi quay lại A bằng cách chỉ định mã bản
→ hệ thống phục vụ lại bản A.

**Acceptance Scenarios**:

1. **Given** một bản cũ còn trong kho ảnh, **When** người vận hành chỉ định mã bản đó, **Then** hệ thống chạy lại bản đó mà **không dựng lại ảnh**.
2. **Given** bản mới không vượt qua kiểm tra sức khoẻ, **When** triển khai chạy, **Then** nó báo thất bại rõ ràng kèm log, thay vì để hệ thống ở trạng thái nửa vời không ai biết.
3. **Given** một thay đổi cấu trúc dữ liệu đã được áp dụng, **When** người vận hành quay lui mã nguồn, **Then** tài liệu nêu rõ rằng thay đổi dữ liệu **không tự quay lui theo**.

---

### User Story 5 - Nhìn thấy hệ thống đang làm gì (Priority: P2)

Người vận hành xem log, trạng thái, và truy cập cơ sở dữ liệu từ máy cá nhân khi cần điều
tra — mà không phải mở cổng cơ sở dữ liệu ra Internet.

**Why this priority**: Cần cho vận hành thật, nhưng hệ thống vẫn phục vụ được khi chưa có.

**Independent Test**: Gây một lỗi có chủ đích, tìm thấy nó trong log tập trung; kết nối vào
cơ sở dữ liệu từ máy cá nhân qua đường hầm bảo mật.

**Acceptance Scenarios**:

1. **Given** hệ thống đang chạy, **When** một yêu cầu gây lỗi, **Then** log của nó xem được ở nơi tập trung, không phải chỉ trên máy.
2. **Given** người vận hành cần xem dữ liệu, **When** họ kết nối từ máy cá nhân, **Then** kết nối đi qua đường hầm bảo mật và **cổng cơ sở dữ liệu không mở ra Internet**.

---

### User Story 6 - Người tiếp theo làm được mà không cần hỏi (Priority: P3)

Một người chưa từng dựng hệ thống này đọc tài liệu và dựng lại được từ đầu.

**Why this priority**: Giá trị dài hạn. Hệ thống chạy được mà không có nó — cho tới khi người
duy nhất biết cách nghỉ việc.

**Independent Test**: Một người khác dựng được môi trường thứ hai chỉ bằng tài liệu trong
repo, không hỏi thêm.

**Acceptance Scenarios**:

1. **Given** repo đã nhận bàn giao, **When** người mới đọc tài liệu triển khai, **Then** họ tìm thấy đủ trình tự dựng máy, cấu hình, bí mật cần khai, và cách xử lý sự cố thường gặp.
2. **Given** cấu hình thay đổi, **When** ai đó sửa, **Then** tài liệu được sửa trong cùng thay đổi đó.

---

### Edge Cases

- **Tên miền chưa trỏ về máy khi triển khai lần đầu**: việc xin chứng chỉ thất bại và hệ thống không phục vụ được HTTPS. Trình tự phải đặt bước trỏ tên miền **trước** bước triển khai, và tài liệu phải nói rõ vì sao thứ tự này không đảo được.
- **Máy khởi động lại**: địa chỉ IP phải không đổi, nếu không tên miền trỏ vào hư không. Đây là lý do IP phải tĩnh ngay từ đầu chứ không phải tối ưu sau.
- **Dựng tài nguyên trong một dự án đã có tài nguyên tên tương tự**: tên máy, tên IP, tên luật tường lửa phải khác, nếu không hoặc báo trùng, hoặc tệ hơn là gắn nhầm vào máy cũ.
- **Thay đổi cấu trúc dữ liệu thất bại giữa chừng**: hệ thống phải dừng ở đó, **không** khởi động phiên bản mới trên dữ liệu chưa chuyển đổi xong.
- **Bí mật cấp tổ chức được thêm sau này**: giá trị của repo phải luôn thắng, kể cả khi bí mật tổ chức xuất hiện về sau.
- **Chứng chỉ hết hạn vào lúc không ai trực**: việc gia hạn phải tự động và thất bại phải nhìn thấy được qua log.
- **Đĩa đầy do ảnh cũ tích tụ**: mỗi lần triển khai phải dọn ảnh cũ, giữ lại đủ để quay lui.

## Requirements *(mandatory)*

### Functional Requirements

#### Cô lập khỏi hệ thống cũ — nhóm quan trọng nhất

- **FR-001**: Việc triển khai PHẢI **không thể** tác động lên máy của `a2matex-be`. Không đủ nếu chỉ dựa vào việc con người nhớ: hệ thống PHẢI tự kiểm tra máy đích và **dừng trước khi thực thi bất cứ lệnh nào** nếu đích không phải máy thuộc hệ thống này.
- **FR-002**: Thông tin kết nối máy đích PHẢI được khai ở **phạm vi riêng của repo này**, và PHẢI thắng bất kỳ giá trị nào thừa hưởng từ phạm vi rộng hơn.
- **FR-003**: Thư mục cài đặt trên máy đích PHẢI khác thư mục của `a2matex-be`.
- **FR-004**: Mọi thao tác xoá trong lúc đồng bộ PHẢI bị giới hạn trong thư mục của hệ thống này.
- **FR-005**: Chừng nào lần triển khai thủ công đầu tiên chưa thành công, hệ thống PHẢI **chỉ** chạy khi có người chủ động kích hoạt. Trigger tự động chỉ được bật sau khi máy đích đã được chứng minh là đúng.
- **FR-006**: Tên của mọi tài nguyên tạo ra trên đám mây PHẢI phân biệt được với tài nguyên của `a2matex-be`, kể cả khi hai bên nằm chung một dự án về sau.

#### Thành phần không dùng tới

- **FR-036**: Hai tiến trình phụ — tiến trình chạy định kỳ và tiến trình xử lý hàng đợi — hiện **tự khởi động cùng hệ thống** và tự khởi động lại khi chết, đã kiểm trong cấu hình. Nhưng tính năng 001 **không đăng ký việc định kỳ nào** và **không dùng hàng đợi**. Spec này PHẢI chốt: tắt chúng ở môi trường này, hoặc để chạy và chấp nhận hai tiến trình không làm gì. Để nguyên vì "nó vốn thế" không phải là một quyết định.
- **FR-037**: Nếu hàng đợi bị gỡ khỏi môi trường này, tiến trình xử lý hàng đợi PHẢI được gỡ **cùng lúc**. Giữ lại một mình nó là giữ một tiến trình chờ một thứ không còn tồn tại.

#### An toàn của các bước khởi tạo dữ liệu

- **FR-038**: Bước sinh bản ghi quyền PHẢI **chịu được việc chạy trên một hệ thống chưa khởi tạo**. Hiện nó đòi phải có sẵn một vai trò quản trị **và** một tài khoản mang vai trò đó, và **ném lỗi** nếu thiếu — nên đưa nó vào trình tự triển khai mà không sửa sẽ làm **lần triển khai đầu tiên thất bại**, vì lúc đó cơ sở dữ liệu còn rỗng. Khi chưa khởi tạo, nó PHẢI bỏ qua mà không làm hỏng lần triển khai — **và PHẢI hiển thị
  việc bỏ qua đó trong đầu ra của lần triển khai**, đủ rõ để người đọc log nhận ra. Bỏ qua
  im lặng là trạng thái nguy hiểm nhất: hệ thống báo xanh trong khi mọi route từ chối tất cả,
  và không có gì chỉ ra nguyên nhân.
- **FR-040**: Bước sinh quyền hiện **chỉ chạy khi được gọi đích danh** — nó nằm sau một công
  tắc mà lệnh khởi động hệ thống **không bật**. Vì vậy "đưa vào trình tự triển khai" PHẢI có
  nghĩa là **một lệnh gọi riêng cho bước đó**, không phải trông chờ nó tự lên cùng các dịch
  vụ khác. Đã kiểm: script triển khai hiện kết thúc bằng một lệnh khởi động **không** chạm tới
  bước này.
- **FR-039**: Bước khởi tạo vai trò **KHÔNG được chạy tự động** trong trình tự triển khai, và tài liệu PHẢI cảnh báo hậu quả của việc chạy lại nó. Đã kiểm: khi tài khoản quản trị đã tồn tại, nó **đặt lại mật khẩu từ biến môi trường** và **ép trạng thái về đang-hoạt-động**. Hệ quả trực tiếp với tính năng 001: một quản trị viên **đã bị thu hồi quyền** sẽ được **khôi phục âm thầm**, và mật khẩu họ tự đổi bị trả về giá trị trong tệp cấu hình.

#### Hạ tầng

- **FR-007**: Hệ thống PHẢI chạy trên một máy ảo riêng trong một **dự án đám mây riêng**, tách biệt về thanh toán và phân quyền.
- **FR-008**: Máy PHẢI có địa chỉ IP **tĩnh**, giữ nguyên qua các lần khởi động lại.
- **FR-009**: Chỉ cổng web và cổng quản trị từ xa được mở ở tường lửa **mức mạng**. Tường lửa trong máy là lớp thứ hai, không thay thế được lớp này.
- **FR-010**: Cơ sở dữ liệu PHẢI nằm trên **dịch vụ quản lý riêng**, không chạy trên máy ứng dụng và không dùng chung với `a2matex-be`.
- **FR-011**: Cổng cơ sở dữ liệu KHÔNG được mở ra Internet. Truy cập từ máy cá nhân PHẢI đi qua đường hầm bảo mật.
- **FR-012**: Kết nối tới cơ sở dữ liệu PHẢI được mã hoá.

#### Phục vụ và chứng chỉ

- **FR-013**: Hệ thống PHẢI phục vụ qua HTTPS với chứng chỉ **tự xin và tự gia hạn**, không cần thao tác tay định kỳ.
- **FR-014**: Truy cập bằng HTTP PHẢI được chuyển hướng sang HTTPS.
- **FR-015**: Trong lúc thay phiên bản, yêu cầu đang đến PHẢI được giữ lại trong một khoảng ngắn thay vì trả lỗi cổng.
- **FR-016**: Hệ thống PHẢI biết nó đứng sau một lớp proxy, để địa chỉ người gọi ghi nhận được là địa chỉ thật — nếu không, cơ chế chống dò theo IP của tính năng 001 sẽ tính toàn bộ lưu lượng về cùng một địa chỉ và khoá nhầm tất cả mọi người.

#### Trình tự triển khai

- **FR-017**: Triển khai PHẢI dừng lại nếu tệp cấu hình trên máy còn giá trị giữ chỗ chưa điền, **trước khi** thay đổi bất cứ thứ gì.
- **FR-018**: Thay đổi cấu trúc dữ liệu PHẢI chạy **xong** trước khi phiên bản mới được khởi động. Thất bại ở bước này PHẢI chặn toàn bộ phần còn lại.
- **FR-019**: Sau khi đổi phiên bản, hệ thống PHẢI được kiểm tra sức khoẻ trong một thời hạn có giới hạn; quá hạn thì coi là thất bại và báo kèm log, không để trạng thái nửa vời.
- **FR-020**: Mỗi lần triển khai PHẢI dọn ảnh cũ nhưng giữ lại đủ để quay lui ngay.
- **FR-021**: Hai lần triển khai KHÔNG được chạy song song.
- **FR-022**: Cổng chất lượng (kiểm lỗi tĩnh, kiểm thử, dựng) PHẢI xanh trước khi ảnh được đẩy lên kho. *(Nguyên tắc IV)*
- **FR-023**: Sau khi thêm hoặc sửa route, bước sinh bản ghi quyền và **xoá bộ nhớ đệm quyền** PHẢI được chạy. *(Nguyên tắc II — thiếu bước này mọi route mới trả lỗi từ chối cho tất cả, kể cả quản trị viên)*
- **FR-023a**: Bước ở FR-023 hiện **KHÔNG tự động chạy** trong quy trình triển khai — đã kiểm: script chạy trên máy đích không gọi nó, và nó nằm sau một công tắc chỉ bật khi có người chủ động gọi. Spec này PHẢI chốt một trong hai: hoặc đưa nó vào trình tự triển khai, hoặc để thủ công nhưng **ghi thành bước bắt buộc trong tài liệu** và nêu rõ triệu chứng khi quên. Để nguyên trạng thái mơ hồ như hiện nay là tái tạo đúng sự cố mà constitution đã ghi lại.

#### Quay lui

- **FR-024**: Người vận hành PHẢI quay lui được về một bản đã có bằng cách chỉ định mã bản, **không cần dựng lại ảnh**.
- **FR-025**: Mỗi ảnh PHẢI được gắn mã nhận dạng theo từng thay đổi, không chỉ nhãn "mới nhất".
- **FR-026**: Tài liệu PHẢI nêu rõ quay lui mã nguồn **không** tự quay lui thay đổi cấu trúc dữ liệu, và phải làm gì khi rơi vào tình huống đó.

#### Cấu hình của tính năng 001

- **FR-027**: Mọi biến cấu hình mà tính năng 001 thêm vào PHẢI có mặt trên máy đích trước lần triển khai đầu tiên. Thiếu một nửa cặp thông tin đăng nhập mạng xã hội sẽ làm hệ thống **từ chối khởi động**, nên đây là lỗi chặn chứ không phải cảnh báo.
- **FR-028**: Địa chỉ chuyển hướng đăng nhập mạng xã hội khai trên máy PHẢI **trùng khớp** với địa chỉ đã đăng ký ở phía nhà cung cấp. Lệch nhau thì việc trao đổi mã uỷ quyền thất bại dù thông tin đăng nhập hoàn toàn đúng.
- **FR-029**: Bước khởi tạo dữ liệu PHẢI tạo đúng **một** tổ chức. Nhiều hơn một tổ chức đang hoạt động làm **mọi cửa đăng nhập** ngừng phục vụ.

#### Quan sát và vận hành

- **FR-030**: Log của hệ thống PHẢI gom về một nơi tập trung, xem được mà không cần đăng nhập vào máy.
- **FR-031**: Người vận hành PHẢI xem được trạng thái và log gần nhất của từng thành phần.
- **FR-032**: Cơ sở dữ liệu PHẢI được sao lưu tự động, và tài liệu PHẢI mô tả cách khôi phục.

#### Tài liệu

- **FR-033**: Repo PHẢI có tài liệu triển khai của riêng nó, đủ để một người chưa từng làm dựng lại được từ đầu. Hai tài liệu tương ứng của `a2matex-be` **không** được mang sang, nên hiện tại repo không có nguồn quy trình nào.
- **FR-034**: Tài liệu PHẢI liệt kê đầy đủ bí mật cần khai và nơi khai chúng.
- **FR-035**: Thay đổi cấu hình triển khai PHẢI đi kèm cập nhật tài liệu trong cùng một thay đổi.

### Key Entities

- **Máy ứng dụng**: máy ảo chạy ứng dụng, bộ nhớ đệm và lớp proxy. Mang IP tĩnh và nhãn để tường lửa nhận diện.
- **Địa chỉ IP tĩnh**: tài nguyên tách rời khỏi máy, nhờ vậy tên miền không bị trỏ sai khi máy khởi động lại.
- **Cơ sở dữ liệu quản lý**: nằm ngoài máy ứng dụng, chỉ nhận kết nối riêng tư và mã hoá.
- **Kho ảnh**: nơi lưu các bản đã dựng, mỗi bản có mã riêng — đây là thứ làm việc quay lui thành chuyện đổi một tham số.
- **Tệp cấu hình trên máy**: chứa mọi bí mật vận hành. **Chỉ tồn tại trên máy**, không bao giờ nằm trong mã nguồn.
- **Bí mật của quy trình tự động**: thông tin kết nối máy đích, khai ở phạm vi riêng của repo.
- **Tên miền**: bản ghi trỏ về IP tĩnh; là điều kiện để xin được chứng chỉ.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Chạy triển khai trong khi cấu hình trỏ về máy của `a2matex-be` → bị từ chối, và **không có lệnh nào** được thực thi trên máy đó. Kiểm chứng bằng log của máy đó không có phiên kết nối mới.
- **SC-002**: Sau khi dựng xong, endpoint kiểm tra sức khoẻ trả lời qua HTTPS với chứng chỉ hợp lệ, và kiểm tra chứng chỉ không cảnh báo.
- **SC-003**: Một người chưa từng dựng hệ thống này dựng lại được môi trường thứ hai **chỉ bằng tài liệu trong repo**, không hỏi thêm ai.
- **SC-004**: Quay lui về bản trước hoàn tất trong dưới **5 phút** và **không dựng lại ảnh**.
- **SC-005**: Khi cổng chất lượng đỏ, **không ảnh nào** xuất hiện trong kho — kiểm bằng danh sách ảnh trước và sau.
- **SC-006**: Trong lúc thay phiên bản, một người gọi API liên tục **không nhận lỗi cổng** nào.
- **SC-007**: Một yêu cầu gây lỗi có thể tìm lại được trong log tập trung trong vòng **2 phút**, không cần đăng nhập vào máy.
- **SC-008**: Quét cổng từ bên ngoài chỉ thấy cổng web và cổng quản trị từ xa; **cổng cơ sở dữ liệu đóng**.
- **SC-009**: Từ lúc đẩy thay đổi tới lúc phiên bản mới phục vụ: dưới **10 phút**.
- **SC-010**: Người dùng đăng nhập từ các địa chỉ khác nhau **không bị tính chung** vào một hạn mức chống dò — chứng minh rằng địa chỉ thật được ghi nhận đúng qua lớp proxy.

## Assumptions

- **Quy mô**: nội bộ một tổ chức, vài chục đến vài trăm tài khoản. Một máy ứng dụng là đủ; chưa cần cân bằng tải hay nhiều vùng.
- **Vùng đặt máy**: chọn vùng gần Việt Nam nhất để giảm độ trễ, giống lựa chọn của `a2matex-be`.
- **Cỡ máy**: cơ sở dữ liệu nằm ngoài máy và không có việc dựng ảnh trên máy, nên cấu hình nhỏ là đủ. Dư tài nguyên có thể nâng sau mà không phải dựng lại.
- **Tên miền**: dùng một tên miền con của tên miền `a2matex` sẵn có. Hai hệ thống vẫn tách biệt hoàn toàn; chỉ chia sẻ tên miền gốc.
- **Hàng đợi tin nhắn**: tính năng 001 **không dùng** hàng đợi. Nên toàn bộ phần hàng đợi và giao diện quản trị hàng đợi được **bỏ khỏi môi trường này**. Đây không chỉ là tiết kiệm tài nguyên: giao diện đó vốn phơi ra Internet và chỉ được bảo vệ bằng xác thực cơ bản, nên bỏ nó đi loại bỏ luôn một bề mặt tấn công không ai cần.
- **Nhánh triển khai**: nhánh chính của repo. Chưa tách môi trường thử nghiệm riêng — khi cần sẽ là một quyết định hạ tầng mới, phải viết spec theo Nguyên tắc V.
- **Tài sản sẵn có**: thư mục `deploy/` và quy trình tự động đã được mang sang từ `a2matex-be` và dùng lại được; phần việc là **trỏ chúng về đúng đích** và bỏ phần hàng đợi, không phải viết lại.
- **Giới hạn của người thực hiện**: công cụ dòng lệnh của nhà cung cấp đám mây **chưa được cài** trên máy đang làm việc, và không có phiên đăng nhập nào. Mọi thao tác tạo tài nguyên, trỏ tên miền, sinh khoá và khai bí mật đều phải do chủ repo thực hiện.

## Out of Scope

- Môi trường thử nghiệm riêng tách khỏi môi trường thật.
- Nhiều máy, cân bằng tải, nhiều vùng.
- Tự động mở rộng theo tải.
- Chuyển dữ liệu từ `a2matex-be` sang — hai hệ thống có cấu trúc dữ liệu khác hẳn nhau.
- Hàng đợi tin nhắn và giao diện quản trị của nó.
- Viết việc chạy định kỳ hoặc việc xử lý hàng đợi mới. Số phận của hai tiến trình đang chạy sẵn thì **nằm trong phạm vi** — xem FR-036.
- Giám sát chủ động và cảnh báo tự động. Phạm vi này dừng ở chỗ log xem được.
- Tự động quay lui khi kiểm tra sức khoẻ thất bại. Quay lui là thao tác có người quyết định.
