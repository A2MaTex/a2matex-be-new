# Phase 1 — Bản kê tài nguyên: Triển khai lên VM Google Cloud riêng

**Feature**: `002-gcp-vm-deploy` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

Feature này không thêm bảng dữ liệu nào. "Mô hình" ở đây là **tập tài nguyên hạ tầng** và
**bề mặt cấu hình** — thứ phải tồn tại, thứ phải đổi, và thứ phải biến mất.

---

## Tài nguyên trên đám mây (chủ repo tạo)

| Tài nguyên | Ràng buộc | Vì sao |
| --- | --- | --- |
| Dự án | Riêng, đã bật thanh toán | Tách thanh toán và phân quyền khỏi `a2matex-be` (FR-007) |
| Địa chỉ IP tĩnh | Tạo **trước** máy, gắn vào máy | Máy khởi động lại không làm tên miền trỏ vào hư không (FR-008) |
| Máy ảo | Nhãn để tường lửa nhận diện; tên khác tài nguyên của `a2matex-be` | FR-006 |
| Luật tường lửa | Chỉ cổng web; cổng quản trị từ xa do mạng mặc định cấp | FR-009 |
| Thể hiện cơ sở dữ liệu quản lý | Địa chỉ nội bộ, bắt buộc mã hoá, sao lưu tự động | FR-010 → FR-012, FR-032 |
| Bản ghi tên miền | Trỏ về IP tĩnh, **trước** lần triển khai đầu | Thiếu nó thì không xin được chứng chỉ |

**Thứ tự không đảo được**: IP tĩnh → máy → tên miền → triển khai. Trỏ tên miền sau khi triển
khai nghĩa là lần triển khai đầu chạy khi tên miền chưa phân giải, và việc xin chứng chỉ thất
bại.

---

## Dịch vụ trong ngăn xếp: giữ, đổi, gỡ

Hiện có 11 dịch vụ. Sau feature này còn **6 khai báo** — nhưng chỉ **3 chạy thường trực**
(bộ nhớ đệm, ứng dụng, lớp proxy); 1 chạy một lần rồi thoát, 2 chỉ chạy khi gọi tay.

| Dịch vụ | Hành động | Lý do |
| --- | --- | --- |
| bộ nhớ đệm | **giữ** | Tính năng 001 dùng cho quyền-theo-vai-trò và bộ đếm chống dò |
| bước đổi cấu trúc dữ liệu | **giữ** | Chạy trước khi app lên (FR-018) |
| ứng dụng | **giữ**, đổi tên container | FR-006 |
| lớp proxy | **giữ**, bỏ khối cấu hình của giao diện hàng đợi | FR-013 → FR-015 |
| khởi tạo vai trò | **giữ**, chỉ gọi tay, **không** tự động hoá | Tạo tổ chức, vai trò, quản trị viên đầu tiên. Chạy lại đặt lại mật khẩu và hoàn tác thu hồi quyền (FR-039) |
| khởi tạo quyền | **giữ**; **gọi đích danh** trong script (không tự lên cùng dịch vụ khác), và **sửa để chịu được hệ thống chưa khởi tạo** | FR-023a, FR-038, FR-040, research R6 + R6b |
| dịch vụ hàng đợi | **gỡ** | Tính năng 001 không dùng |
| khởi tạo chủ đề hàng đợi | **gỡ** | Không còn hàng đợi để khởi tạo |
| giao diện quản trị hàng đợi | **gỡ** | Cửa công khai chỉ có xác thực cơ bản, đọc được mọi thông điệp — xem research R4 |
| tiến trình đọc hàng đợi | **gỡ** | Không có handler nào; giữ lại là chờ thứ không tồn tại (FR-037) |
| tiến trình chạy định kỳ | **gỡ** | Thư mục đăng ký việc rỗng (research R5) |

**Kho dữ liệu của hàng đợi** cũng gỡ theo.

### Ba chỗ phải sửa đồng bộ khi gỡ một dịch vụ

Đây là nơi dễ sai nhất của feature này:

1. **Định nghĩa dịch vụ** trong cấu hình ngăn xếp.
2. **Vòng lặp chờ sức khoẻ** trong script triển khai — liệt kê **tên container cứng**. Để sót
   một tên đã gỡ thì mọi lần triển khai đều treo tới hết thời hạn rồi báo thất bại, **sau khi
   phiên bản mới đã lên**. Hệ thống thực ra đang chạy mà quy trình báo đỏ.
3. **Khối cấu hình trong lớp proxy** — chỉ áp dụng với giao diện quản trị hàng đợi.

---

## Bề mặt cấu hình

### Giá trị phải đổi khỏi mặc định kế thừa

| Giá trị | Hiện tại | Vì sao phải đổi |
| --- | --- | --- |
| Thư mục cài đặt trên máy | trùng đường dẫn của `a2matex-be` | FR-003 |
| Tiền tố tên container | trùng tiền tố của `a2matex-be` | FR-006 |
| Tên miền của lớp proxy | chưa đặt | Điều kiện để xin chứng chỉ |
| Địa chỉ liên hệ cho chứng chỉ | chưa đặt | Nhà cung cấp chứng chỉ yêu cầu |

### Giá trị phải khai trên máy, không bao giờ vào mã nguồn

Tệp cấu hình production **chỉ tồn tại trên máy**. Sau khi bổ sung ở feature 001, nó gồm:

- Kết nối cơ sở dữ liệu, kèm hai tham số bắt buộc về mã hoá
- Khoá ký phiên làm việc
- Khoá mã hoá
- Thông tin dịch vụ gửi thư
- Tổ chức khởi đầu và quản trị viên đầu tiên
- **Thông tin đăng nhập mạng xã hội** — khai nửa cặp làm **app từ chối khởi động**
- **Danh sách địa chỉ chuyển hướng** — phải trùng khớp với cấu hình phía nhà cung cấp
- Ngưỡng chống dò

Script triển khai đã **dừng lại khi còn giá trị giữ chỗ**, trước khi thay đổi bất cứ thứ gì.

### Bí mật của quy trình tự động

| Bí mật | Phạm vi | Ghi chú |
| --- | --- | --- |
| địa chỉ máy đích | **repository** | Phải đè giá trị thừa hưởng cấp tổ chức (FR-002) |
| tài khoản đăng nhập máy | **repository** | |
| khoá riêng để đăng nhập máy | **repository** | Sinh riêng cho quy trình tự động, không dùng lại khoá cá nhân |
| cổng đăng nhập | repository, tuỳ chọn | Có giá trị mặc định |

---

## Tệp dấu máy đích

Thành phần **mới** của feature này, và là thứ hiện thực hoá FR-001.

| Thuộc tính | Giá trị |
| --- | --- |
| Vị trí | Trong thư mục cài đặt, trên máy đích |
| Nội dung | Một định danh mà repo này biết |
| Ai tạo | Người vận hành, một lần khi dựng máy |
| Ai đọc | Bước kiểm tra trước trong quy trình tự động |
| Khi sai hoặc thiếu | Dừng toàn bộ, **trước mọi thao tác ghi** |

**Vì sao nó hiệu quả**: máy của `a2matex-be` không có tệp này và sẽ không bao giờ có. Mặc
định là thất bại an toàn — một máy chưa được chuẩn bị cho repo này không nhận được thao tác
ghi nào.

**Vì sao vị trí của phép kiểm quan trọng hơn bản thân phép kiểm**: thao tác đồng bộ có xoá
file chạy **trước** script trên máy đích. Đặt phép kiểm trong script đó là đặt sau thiệt hại.
Nó phải là một bước riêng, chỉ đọc, đứng trước bước đồng bộ.

---

## Bất biến

| # | Bất biến | Giữ bởi |
| --- | --- | --- |
| 1 | Không thao tác ghi nào chạm máy không thuộc hệ thống này | Tệp dấu + bước kiểm tra trước |
| 2 | Cơ sở dữ liệu không nghe từ Internet | Địa chỉ nội bộ + luật tường lửa |
| 3 | Phiên bản mới không bao giờ chạy trên dữ liệu chưa chuyển đổi xong | Thứ tự trong script triển khai |
| 4 | **Sau khi khởi tạo dữ liệu xong**, mọi route đều có bản ghi quyền | Bước khởi tạo quyền, gọi tay một lần lúc đầu rồi tự động ở mọi lần sau (R6, FR-038, FR-040) |
| 5 | Đúng một tổ chức đang hoạt động | Bước khởi tạo vai trò (FR-029), chạy tay đúng **một** lần |
| 6 | Địa chỉ người gọi ghi nhận là địa chỉ thật | Cấu hình tin tưởng lớp proxy (FR-016) |

Bất biến 6 nhìn như chi tiết nhỏ nhưng không phải: sai nó thì cơ chế chống dò theo địa chỉ
của tính năng 001 gom **toàn bộ lưu lượng về một địa chỉ duy nhất** — là địa chỉ của lớp
proxy — và chặn nhầm tất cả mọi người.
