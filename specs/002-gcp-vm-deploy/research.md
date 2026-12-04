# Phase 0 — Research: Triển khai lên VM Google Cloud riêng

**Feature**: `002-gcp-vm-deploy` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

Mỗi mục là một chỗ spec để ngỏ phần "làm bằng cách nào". Mọi kết luận dựa trên nội dung thật
của `deploy/`, `.github/workflows/deploy.yml` và `src/` trong repo này, không dựa trên giả
định về cách a2matex-be đang chạy.

---

## R1 — Làm cách nào để triển khai nhầm sang máy a2matex-be trở nên bất khả thi? (FR-001)

**Quyết định**: thêm một **bước kiểm tra trước** trong quy trình tự động, chạy **trước mọi
thao tác ghi**. Nó đọc một tệp dấu trên máy đích và so với một giá trị mà repo này biết. Sai
hoặc thiếu tệp → dừng ngay.

**Chi tiết quyết định thành công hay thất bại**: bước ghi đè nguy hiểm **xảy ra trước** khi
script của ta chạy. Thứ tự hiện tại trong quy trình là:

```
1. rsync --delete deploy/  →  máy đích        ← THAO TÁC PHÁ HOẠI, chạy trước
2. ssh … bash vps-deploy.sh                    ← script của ta, chạy sau
```

Nghĩa là **đặt phép kiểm vào `vps-deploy.sh` là vô dụng** — tới lúc nó chạy thì file trên máy
đích đã bị xoá và ghi đè rồi. Phép kiểm phải là một bước SSH **riêng, đứng trước bước đồng
bộ**, và chỉ đọc chứ không ghi.

Tệp dấu do người vận hành tạo một lần khi dựng máy. Máy của a2matex-be không có tệp đó, nên
mặc định là **thất bại an toàn**: một máy chưa được chuẩn bị cho repo này sẽ không bao giờ
nhận được thao tác ghi nào.

**Phương án đã loại**: so khớp tên máy hoặc địa chỉ. Chúng thay đổi khi dựng lại máy, và một
giá trị sai lại thành "chặn nhầm máy đúng" — người vận hành sẽ học cách bỏ qua phép kiểm,
đúng thứ ta muốn tránh.

---

## R2 — Bí mật của repo phải thắng bí mật cấp tổ chức (FR-002)

**Quyết định**: khai `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PORT` ở **phạm vi
repository**, và ghi vào tài liệu rằng đây là điều kiện bắt buộc trước lần triển khai đầu.

**Lý do**: nền tảng CI ưu tiên bí mật phạm vi hẹp hơn phạm vi rộng, nên giá trị của repo tự
động thắng. Nhưng đây là hành vi **ngầm** — không có gì trong repo cho thấy bí mật cấp tổ
chức tồn tại, và nếu ai đó xoá bí mật của repo thì giá trị thừa hưởng lại âm thầm có hiệu
lực. Vì vậy R1 vẫn cần thiết: nó là lớp phòng vệ không phụ thuộc vào việc ai đã khai gì ở đâu.

---

## R3 — Phân biệt tài nguyên với a2matex-be (FR-003, FR-006)

**Quyết định**: đổi ba nhóm tên.

| Thứ | Hiện tại | Vì sao phải đổi |
| --- | --- | --- |
| Thư mục cài đặt | `/opt/a2matex` | Trùng hoàn toàn với đường dẫn của a2matex-be — nếu hai bên từng chạy chung máy, hoặc nếu bí mật trỏ nhầm, thì cùng một đường dẫn bị ghi đè |
| Tên container | `a2matex-app`, `a2matex-cron`, `a2matex-caddy`… (hardcode) | Trùng tên làm hai stack không cùng tồn tại được, và làm log khó phân biệt khi điều tra |
| Tài nguyên đám mây | `a2matex-vps`, `a2matex-ip`, `a2matex-allow-web` | Nếu về sau hai bên nằm chung một dự án, tên trùng hoặc báo lỗi hoặc tệ hơn là gắn nhãn vào máy cũ |

**Lưu ý không hiển nhiên**: tên container được **hardcode** trong cấu hình compose **và**
trong vòng lặp chờ sức khoẻ của script triển khai. Đổi một chỗ mà quên chỗ kia thì script chờ
một container không tồn tại cho tới hết thời hạn rồi báo thất bại.

---

## R4 — Gỡ hàng đợi và tiến trình đọc hàng đợi (FR-036, FR-037)

**Quyết định**: gỡ cả bốn thứ — dịch vụ hàng đợi, bước khởi tạo chủ đề, giao diện quản trị
hàng đợi, và kho dữ liệu của nó — **cùng với** tiến trình đọc hàng đợi.

**Lý do, theo thứ tự quan trọng**:

1. **Bề mặt tấn công.** Giao diện quản trị hàng đợi nằm trên một địa chỉ công khai, chỉ được
   bảo vệ bằng xác thực cơ bản, và **đọc được mọi nội dung thông điệp**. Tính năng 001 không
   dùng hàng đợi, nên đây là một cửa ra Internet không đổi lại được gì.
2. **Bộ nhớ.** Riêng giao diện đó đặt giới hạn 384 MB, và chú thích trong cấu hình ghi rằng
   không giới hạn thì máy ảo Java lấy khoảng 950 MB. Trên một máy nhỏ, đó là phần đáng kể.
3. **Tiến trình đọc hàng đợi không có việc gì làm**: đã kiểm, repo không có handler nào.

**Điều phải không quên**: vòng lặp chờ sức khoẻ trong script triển khai **liệt kê tên container
cứng**, trong đó có hàng đợi và tiến trình đọc. Gỡ dịch vụ mà quên sửa vòng lặp thì **mọi lần
triển khai đều thất bại** sau khi hết thời hạn chờ — và thất bại ở bước cuối, sau khi đã thay
phiên bản, nên hệ thống thực ra đang chạy mà quy trình lại báo đỏ.

---

## R5 — Tiến trình chạy định kỳ: giữ hay gỡ? (FR-036)

**Quyết định**: **gỡ** khỏi môi trường này.

**Lý do**: thư mục đăng ký việc định kỳ **rỗng** — đã kiểm. Giữ lại nghĩa là một container
chạy suốt, có kiểm tra sức khoẻ riêng mà script triển khai phải chờ, để không làm gì cả. Nó
cũng cộng vào thời gian của mỗi lần triển khai.

**Khi nào đảo lại**: lúc có việc định kỳ đầu tiên. Lúc đó phải thêm lại **ba chỗ**: dịch vụ
trong cấu hình, tên trong vòng lặp chờ sức khoẻ, và biến cổng dành cho kiểm tra sức khoẻ.
Tài liệu phải ghi đủ ba để lần sau không sót.

---

## R6 — Sinh bản ghi quyền và xoá bộ nhớ đệm: tự động hay thủ công? (FR-023a)

**Quyết định**: **đưa vào trình tự triển khai**, chạy sau khi đổi cấu trúc dữ liệu và trước
khi kiểm tra sức khoẻ.

**Lý do**: để thủ công là tái tạo đúng sự cố mà constitution đã ghi lại. Triệu chứng của việc
quên rất dễ bị chẩn đoán nhầm — **mọi route mới trả lỗi từ chối cho tất cả, kể cả quản trị
viên**, nên nó trông như lỗi phân quyền chứ không phải lỗi triển khai. Người điều tra sẽ đi
tìm trong mã nguồn phân quyền thay vì nghĩ tới bước seed.

Bước này **an toàn khi chạy lặp lại**: nó đồng bộ bản ghi quyền theo các route đang khai báo
rồi xoá bộ nhớ đệm, nên chạy mỗi lần triển khai không gây hại kể cả khi không có route nào đổi.

**Phương án đã loại**: để thủ công nhưng ghi đậm trong tài liệu. Tài liệu không ngăn được việc
quên lúc 2 giờ sáng, mà cái giá của việc quên là toàn bộ hệ thống từ chối mọi người.

### Điều kiện chặn: bước này hiện KHÔNG chạy được trên hệ thống chưa khởi tạo

Đã kiểm mã nguồn: trước khi làm gì, nó đi tìm **một vai trò quản trị** và **một tài khoản
mang vai trò đó**, và **ném lỗi** nếu thiếu bất kỳ cái nào.

Trên lần triển khai đầu tiên, cơ sở dữ liệu vừa được tạo cấu trúc xong và **chưa có gì cả** —
vai trò do bước khởi tạo vai trò tạo ra, mà bước đó chạy **sau** khi hệ thống lên. Nên nếu
đưa bước sinh quyền vào trình tự triển khai nguyên như hiện nay, **lần triển khai đầu tiên sẽ
thất bại**, và thất bại theo cách khó đoán: báo lỗi "không tìm thấy bản ghi" chứ không nói gì
về việc hệ thống chưa được khởi tạo.

**Nên quyết định R6 đi kèm một sửa đổi bắt buộc** (FR-038): khi chưa có vai trò quản trị,
bước này **báo rõ và bỏ qua** thay vì ném lỗi. Sau đó trình tự hoạt động ở cả hai trường hợp:

| Lần | Diễn biến |
| --- | --- |
| Triển khai đầu | sinh quyền **bỏ qua, có in ra lý do** → hệ thống lên → người vận hành khởi tạo vai trò → chạy sinh quyền một lần bằng tay |
| Các lần sau | sinh quyền chạy bình thường, tự động |

Việc **in ra lý do** không phải chi tiết thẩm mỹ. Bỏ qua im lặng biến một sự cố thành trạng
thái xanh vĩnh viễn: nếu người vận hành không bao giờ khởi tạo vai trò, mọi lần triển khai
sau đó cũng bỏ qua, hệ thống luôn báo thành công, và mọi route từ chối tất cả mà không có gì
đỏ ở bất kỳ đâu.

### Điều kiện chặn thứ hai: "đưa vào trình tự" không có nghĩa là thêm vào danh sách dịch vụ

Đã kiểm cấu hình ngăn xếp: bước sinh quyền nằm sau một **công tắc chọn nhóm**, và lệnh khởi
động mà script dùng ở bước cuối **không bật công tắc đó**. Đã kiểm script: nó kết thúc bằng
một lệnh khởi động chung, và lệnh đó không chạm tới bước sinh quyền.

Nghĩa là bước này sẽ **không tự lên** cùng các dịch vụ khác, dù có mặt trong cấu hình. Tự
động hoá nó đòi **một lệnh gọi đích danh** trong script, đặt sau bước đổi cấu trúc dữ liệu —
giống cách script đã gọi riêng bước đổi dữ liệu, chứ không giống cách nó khởi động các dịch
vụ thường trực (FR-040).

Đây là cái bẫy nguy hiểm nhất của R6: thêm bước vào cấu hình trông **y như** đã tự động hoá,
và trình tự trong tài liệu cũng trông đúng — nhưng kết quả chạy thật **giống hệt hiện trạng**.

---

## R6b — Vì sao bước khởi tạo vai trò KHÔNG được tự động hoá (FR-039)

**Quyết định**: giữ **thủ công**, và cảnh báo trong tài liệu.

**Lý do, đã kiểm trên mã nguồn**: khi tài khoản quản trị đã tồn tại, bước này không bỏ qua mà
**ghi đè**: đặt lại mật khẩu từ biến môi trường và ép trạng thái về đang-hoạt-động.

Hai hệ quả, cái thứ hai nghiêm trọng hơn:

1. Mật khẩu mà quản trị viên tự đổi bị trả về giá trị nằm trong tệp cấu hình trên máy.
2. Một quản trị viên **đã bị thu hồi quyền** theo FR-030 của tính năng 001 sẽ được **khôi
   phục âm thầm**. Không có log nào nói rằng một người bị thu hồi vừa quay lại.

Tự động hoá bước này nghĩa là **mỗi lần triển khai đều hoàn tác một thao tác thu hồi quyền**.
Đó là lý do nó phải ở ngoài trình tự, ngược với R6.

---

## R7 — Cơ sở dữ liệu trên dịch vụ quản lý (FR-010 → FR-012)

**Quyết định**: dùng thể hiện cơ sở dữ liệu quản lý **riêng**, kết nối qua địa chỉ nội bộ, bắt
buộc mã hoá.

**Xác nhận**: cấu hình compose **không có** dịch vụ cơ sở dữ liệu — đã kiểm. Nghĩa là kiến
trúc "cơ sở dữ liệu nằm ngoài máy" đã có sẵn, không phải sửa gì ở tầng này.

**Hai tham số kết nối không được bỏ**, cả hai đều đã có trong tệp cấu hình mẫu kèm giải
thích: một tham số bắt buộc mã hoá, và một tham số khiến trình điều khiển không đi xác minh
chứng chỉ máy chủ theo kho chứng chỉ hệ thống — thiếu nó thì kết nối thất bại vì dịch vụ quản
lý dùng chứng chỉ riêng. Công cụ migration bỏ qua tham số thứ hai, nên một chuỗi kết nối phục
vụ được cả hai.

---

## R8 — Khi nào bật triển khai tự động? (FR-005)

**Quyết định**: giữ **chỉ chạy khi có người chủ động kích hoạt** cho tới khi một lần triển
khai thủ công thành công trên máy mới. Sau đó mới bật theo nhánh.

**Lý do**: trigger đã bị gỡ có chủ đích vì repo trỏ nhầm máy. Bật lại trước khi chứng minh
được máy đích đúng là lặp lại chính xác tình huống cũ, chỉ khác là lần này tự động nên không
ai kịp can thiệp.

**Thứ tự bắt buộc**: dựng máy → tạo tệp dấu (R1) → khai bí mật phạm vi repo (R2) → triển khai
tay một lần → xác nhận đúng máy → **rồi mới** bật trigger.

---

## R9 — Tài liệu triển khai (FR-033 → FR-035)

**Quyết định**: viết `docs/deployment-runbook.md` cho repo này, lấy cấu trúc từ runbook của
a2matex-be nhưng **chỉ giữ phần thuộc về hệ thống này**.

**Lý do**: hai tài liệu tương ứng của a2matex-be **không được mang sang**, nên hiện repo
không có nguồn quy trình nào — trong khi constitution lại tham chiếu tới chúng. Runbook bên
kia dài gần 1.300 dòng và phần lớn nói về các tính năng không tồn tại ở đây (sàn giao dịch,
ví tiền, đối soát ngân hàng). Chép nguyên sang sẽ tạo ra một tài liệu mà quá nửa là sai.

**Phần giữ lại**: dựng máy, mở tường lửa, trỏ tên miền, tạo khoá cho quy trình tự động, khai
bí mật, tạo cơ sở dữ liệu, tạo tệp cấu hình, khởi tạo dữ liệu, kiểm tra, truy cập cơ sở dữ
liệu từ máy cá nhân, thu log, quay lui, và các sự cố thường gặp.

**Phần bỏ**: mọi mục gắn với tính năng của a2matex-be.

---

## R10 — Giới hạn của người thực hiện

**Quyết định**: tách rõ việc nào sửa trong repo, việc nào chủ repo phải chạy tay.

Công cụ dòng lệnh của nhà cung cấp đám mây **chưa được cài** trên máy đang làm việc và không
có phiên đăng nhập nào. Nên:

| Làm được trong repo | Chủ repo phải tự làm |
| --- | --- |
| Sửa cấu hình compose, lớp proxy, script triển khai, quy trình tự động | Tạo dự án, bật thanh toán, tạo máy và địa chỉ tĩnh |
| Viết tài liệu và danh sách lệnh chính xác | Mở tường lửa, trỏ tên miền |
| Bổ sung biến cấu hình mẫu | Sinh khoá, tạo tệp dấu, khai bí mật, tạo tệp cấu hình trên máy |

Kết quả của phần thứ hai không kiểm chứng được từ đây, nên `quickstart.md` phải cho mỗi bước
một **phép kiểm quan sát được** để người thực hiện tự biết mình đã làm đúng chưa.
