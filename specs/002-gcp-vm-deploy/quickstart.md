# Phase 1 — Quickstart: dựng và kiểm chứng

**Feature**: `002-gcp-vm-deploy` | **Spec**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/README.md)

Tài liệu này mô tả **trình tự dựng lần đầu và cách tự biết mình đã làm đúng**. Lệnh đầy đủ
thuộc về runbook mà FR-033 yêu cầu; ở đây là khung và các phép kiểm.

> **Phần lớn các bước dưới đây chỉ chủ repo làm được.** Công cụ dòng lệnh của nhà cung cấp
> đám mây chưa được cài trên máy phát triển và không có phiên đăng nhập nào. Vì vậy mỗi bước
> đều kèm một **phép kiểm quan sát được** — không phải để cho đẹp, mà vì không ai khác kiểm
> hộ được.

---

## Trước khi bắt đầu

Chuẩn bị sẵn: một dự án đám mây đã bật thanh toán, quyền sửa bản ghi tên miền, quyền khai bí
mật trên kho mã.

---

## A. Dựng hạ tầng

### A1. Địa chỉ tĩnh, trước khi tạo máy

**Phép kiểm**: lệnh mô tả địa chỉ in ra một địa chỉ IP. Ghi lại — nó là giá trị cho bản ghi
tên miền ở A3 và cho bí mật ở B2.

> Tạo địa chỉ **trước** máy. Gắn sau khiến máy mang địa chỉ tạm trong khoảng thời gian đó, và
> địa chỉ tạm đổi khi máy khởi động lại.

### A2. Máy ảo và tường lửa

Đặt tên **khác** tài nguyên của `a2matex-be` (FR-006). Gắn nhãn khớp với luật tường lửa.

**Phép kiểm**: đăng nhập được vào máy bằng khoá vừa sinh, và lệnh kiểm tra quyền quản trị trả
về thành công.

> Tường lửa ở mức mạng là lớp bắt buộc. Tường lửa trong máy **không thay thế được** nó — mở
> cổng trong máy mà quên mức mạng thì không ai vào được, và triệu chứng là "hết thời gian
> chờ" chứ không phải "bị từ chối", nên rất dễ đi tìm nhầm chỗ.

### A3. Trỏ tên miền

**Phép kiểm**: truy vấn tên miền trả về đúng địa chỉ tĩnh ở A1.

> **Phải xong trước khi triển khai.** Nhà cung cấp chứng chỉ xác minh quyền sở hữu bằng cách
> truy cập tên miền, nên tên miền chưa phân giải thì lần triển khai đầu lên nhưng không phục
> vụ được kênh mã hoá.

### A4. Cơ sở dữ liệu quản lý

Thể hiện **riêng**, không dùng chung với `a2matex-be`. Bật địa chỉ nội bộ, bật sao lưu tự động.

**Phép kiểm**: từ trong máy ảo, kết nối tới cơ sở dữ liệu thành công; từ ngoài Internet, cổng
đó **không phản hồi**.

---

## B. Nối quy trình tự động vào máy mới

### B1. Tệp dấu máy đích

Tạo tệp dấu trong thư mục cài đặt, chứa định danh mà repo này biết.

**Phép kiểm**: đọc lại tệp thấy đúng giá trị.

> Đây là thứ duy nhất ngăn một lần triển khai nhầm sang máy của `a2matex-be`. Máy đó không có
> tệp này và sẽ không bao giờ có, nên mặc định là **thất bại an toàn**.

### B2. Bí mật ở phạm vi repository

Khai đủ các giá trị bắt buộc ở [contracts](./contracts/README.md#3-bí-mật-của-quy-trình-tự-động).

**Phép kiểm**: danh sách bí mật của repo hiển thị đủ số mục, và chúng nằm ở mục của **repo**
chứ không phải mục kế thừa.

> Nếu bí mật cùng tên tồn tại ở cấp tổ chức, giá trị của repo thắng — nhưng đó là hành vi
> ngầm. Xoá bí mật của repo thì giá trị cũ âm thầm có hiệu lực trở lại. Đó là lý do B1 vẫn
> cần thiết dù B2 đã làm đúng.

### B3. Tệp cấu hình trên máy

Tạo từ tệp mẫu trong repo, điền hết giá trị giữ chỗ.

**Phép kiểm**: tìm chuỗi giữ chỗ trong tệp → không còn kết quả nào.

> Script triển khai cũng kiểm điều này và dừng nếu còn sót — nhưng dừng ở bước 5, **sau** khi
> đã đồng bộ tệp. Kiểm trước ở đây tiết kiệm một vòng.

---

## C. Triển khai lần đầu

Kích hoạt **bằng tay**. Chưa bật tự động (FR-005).

**Phép kiểm theo thứ tự thất bại** — mỗi bước hỏng cho một triệu chứng khác nhau:

| Triệu chứng | Nguyên nhân gần như chắc chắn |
| --- | --- |
| Dừng ngay, chưa chạm máy | Tệp dấu sai hoặc thiếu (B1) |
| Dừng trước khi dựng ảnh | Cổng chất lượng đỏ |
| Dừng ngay sau khi đồng bộ | Tệp cấu hình còn giá trị giữ chỗ (B3) |
| Dừng ở bước đổi cấu trúc dữ liệu | Chuỗi kết nối sai, hoặc thiếu tham số mã hoá |
| Một dịch vụ không báo khoẻ | Xem log của chính dịch vụ đó |
| **Chờ một container không tồn tại** | Vòng lặp chờ sức khoẻ còn tên dịch vụ đã gỡ — xem research R4 |
| **Xanh hết, nhưng mọi route từ chối mọi người** | Bước sinh quyền **không thực sự chạy** — xem dưới |

Hai dòng cuối là cặp bẫy riêng của feature này, và chúng ngược nhau.

Dòng áp chót xảy ra **sau** khi phiên bản mới đã lên: hệ thống thực ra đang chạy mà quy trình
báo đỏ.

Dòng cuối thì **không bao giờ báo đỏ**, nên nguy hiểm hơn. Nó có hai nguyên nhân, phân biệt
bằng đầu ra của lần triển khai:

| Đầu ra ở bước 7 | Nguyên nhân | Xử lý |
| --- | --- | --- |
| Có dòng báo "bỏ qua vì hệ thống chưa khởi tạo" | Bình thường ở lần đầu | Làm mục D |
| **Không có dòng nào cho bước 7** | Bước 7 nằm sau một công tắc mà lệnh khởi động không bật, và script chưa gọi nó đích danh (FR-040) | Lỗi triển khai, không phải lỗi phân quyền — sửa script |

Dòng thứ hai trông **y hệt** một lỗi phân quyền, và đó là lý do nó tốn nhiều giờ điều tra.

---

## D. Khởi tạo dữ liệu — chỉ lần đầu

Thứ tự ở đây **không đảo được**, và nó khác với các lần triển khai sau:

| Bước | Lần đầu | Các lần sau |
| --- | --- | --- |
| Khởi tạo vai trò | **chạy tay**, một lần | **không chạy lại** — xem cảnh báo dưới |
| Sinh quyền | **chạy tay** một lần, sau khi vai trò đã có | tự động trong trình tự triển khai |

> **Vì sao sinh quyền không tự lo được ở lần đầu**: nó cần một vai trò quản trị và một tài
> khoản mang vai trò đó mới chạy được. Lần triển khai đầu diễn ra trên cơ sở dữ liệu vừa tạo
> cấu trúc xong, chưa có gì — nên bước đó **tự bỏ qua** và báo rõ (FR-038). Sau khi bạn khởi
> tạo vai trò, chạy sinh quyền một lần bằng tay; từ đó trở đi nó tự chạy.

> ⚠️ **KHÔNG chạy lại bước khởi tạo vai trò** sau lần đầu (FR-039). Khi tài khoản quản trị đã
> tồn tại, nó **đặt lại mật khẩu từ tệp cấu hình** và **ép trạng thái về đang-hoạt-động** —
> nghĩa là nó **hoàn tác một thao tác thu hồi quyền** mà không ghi lại gì. Nếu cần đặt lại
> mật khẩu quản trị, dùng chức năng đặt lại mật khẩu trong ứng dụng, không dùng bước seed.

**Phép kiểm**:
- Đúng **một** tổ chức đang hoạt động. Nhiều hơn một làm **mọi cửa đăng nhập trả lỗi dịch vụ**.
- Hai vai trò hệ thống.
- Quản trị viên đầu tiên đăng nhập được qua tên miền.

---

## E. Kiểm chứng toàn hệ thống

### E1. Phục vụ và chứng chỉ

Gọi endpoint kiểm tra sức khoẻ qua tên miền bằng kênh mã hoá → thành công, chứng chỉ không
cảnh báo. Gọi bằng kênh không mã hoá → được chuyển hướng.

### E2. Không thể triển khai nhầm (SC-001)

Tạm trỏ cấu hình về một máy khác rồi kích hoạt triển khai.

**Đạt khi**: dừng ở bước kiểm tra, và **không phiên đăng nhập mới nào** xuất hiện trong log
của máy đó.

> Đây là phép kiểm quan trọng nhất của cả feature, và là phép kiểm duy nhất chứng minh được
> rằng cơ chế bảo vệ thật sự hoạt động chứ không chỉ tồn tại trong cấu hình. Làm nó **một
> lần**, ngay sau lần triển khai đầu thành công.

### E3. Bề mặt mạng (SC-008)

Quét cổng từ ngoài → chỉ thấy cổng web và cổng quản trị từ xa. **Cổng cơ sở dữ liệu đóng.**

### E4. Địa chỉ thật qua lớp proxy (SC-010)

Gõ sai mật khẩu nhiều lần từ **hai địa chỉ khác nhau**.

**Đạt khi**: địa chỉ thứ hai **không bị phạt** vì hành vi của địa chỉ thứ nhất.

> Sai điều này thì cơ chế chống dò của tính năng 001 gom mọi người về địa chỉ của lớp proxy
> và chặn nhầm tất cả. Hệ thống vẫn **lên xanh**, nên không có cách nào khác để phát hiện
> ngoài việc thử.

### E5. Quay lui (SC-004)

Triển khai một bản thứ hai, rồi quay lại bản đầu bằng cách chỉ định mã bản.

**Đạt khi**: hoàn tất dưới 5 phút và **không dựng lại ảnh**.

> Quay lui mã nguồn **không** quay lui thay đổi cấu trúc dữ liệu. Nếu bản bị quay lui có kèm
> thay đổi dữ liệu, đọc mục tương ứng trong runbook trước khi làm.

### E6. Log tập trung (SC-007)

Gây một lỗi có chủ đích, tìm lại nó ở nơi thu log trong vòng 2 phút, **không đăng nhập vào máy**.

---

## F. Bật tự động

Chỉ sau khi C, D, E đều đạt — **đặc biệt là E2**.

**Phép kiểm**: đẩy một thay đổi nhỏ lên nhánh triển khai → quy trình chạy, phiên bản mới phục
vụ trong dưới 10 phút (SC-009).

---

## Những gì KHÔNG kiểm chứng được từ máy phát triển

Nói rõ để không ai tưởng đã xong:

- Toàn bộ mục A và B: cần quyền trên tài khoản đám mây và trên kho mã.
- E2: cần một máy thật để từ chối.
- E4: cần hai địa chỉ khác nhau đi qua lớp proxy thật.

Phần sửa trong repo thì kiểm được bằng các cổng chất lượng sẵn có.
