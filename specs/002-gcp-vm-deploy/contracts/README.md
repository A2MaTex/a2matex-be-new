# Phase 1 — Contracts: bề mặt vận hành

**Feature**: `002-gcp-vm-deploy` | **Spec**: [spec.md](../spec.md)

Feature này không có API. "Hợp đồng" của nó là ba thứ: **cách kích hoạt triển khai**, **bí mật
và cấu hình phải khai**, và **điều kiện dừng**. Tài liệu này mô tả hình dạng; lệnh cụ thể nằm
trong `quickstart.md` và runbook.

---

## 1. Điểm kích hoạt

| Cách | Khi nào dùng | Điều kiện |
| --- | --- | --- |
| Kích hoạt bằng tay | Lần đầu, và mọi lần cho tới khi máy đích được chứng minh là đúng | Luôn khả dụng |
| Kích hoạt bằng tay, kèm mã bản | Quay lui | Mã bản phải còn trong kho ảnh |
| Tự động theo nhánh | Sau khi lần thủ công đầu tiên thành công | **Chưa bật** — xem FR-005 |

Hai lần triển khai không chạy song song; lần sau xếp hàng chờ.

---

## 2. Trình tự một lần triển khai

Thứ tự này là hợp đồng, không phải chi tiết triển khai — đảo bất kỳ bước nào cũng phá một FR.

```
1. Kiểm tra máy đích          ← CHỈ ĐỌC. Sai → dừng, chưa ghi gì (FR-001)
2. Cổng chất lượng            ← Đỏ → dừng, chưa đẩy ảnh (FR-022)
3. Dựng và đẩy ảnh            ← Gắn mã theo từng thay đổi (FR-025)
4. Đồng bộ tệp triển khai     ← Thao tác ghi ĐẦU TIÊN. Phạm vi xoá giới hạn trong thư mục của hệ thống này (FR-004)
5. Kiểm tệp cấu hình          ← Còn giá trị giữ chỗ → dừng (FR-017)
6. Đổi cấu trúc dữ liệu       ← Thất bại → dừng, KHÔNG khởi động phiên bản mới (FR-018)
7. Sinh quyền + xoá bộ nhớ đệm ← Tự động (FR-023a), bằng LỆNH GỌI RIÊNG (FR-040).
                                 Bỏ qua **có thông báo** khi hệ thống chưa khởi tạo (FR-038)
8. Thay phiên bản
9. Chờ sức khoẻ, có thời hạn  ← Quá hạn → thất bại kèm log (FR-019)
10. Dọn ảnh cũ, giữ đủ để quay lui (FR-020)
```

Bước 1 **phải đứng trước bước 4**. Đây là điểm dễ sai nhất của cả feature: thao tác ghi xảy
ra ở bước 4, nên một phép kiểm đặt sau đó là đặt sau thiệt hại.

**Bước khởi tạo vai trò KHÔNG nằm trong trình tự này** và không được đưa vào (FR-039): chạy
lại nó sẽ đặt lại mật khẩu quản trị và hoàn tác một thao tác thu hồi quyền.

**Bước 7 không tự lên cùng các dịch vụ khác** (FR-040). Nó nằm sau một công tắc mà lệnh khởi
động không bật, nên phải được gọi đích danh. Thêm nó vào danh sách dịch vụ rồi dừng lại ở đó
sẽ cho kết quả **y hệt hiện trạng**: trình tự trông như đã có bước 7, nhưng bước 7 không chạy.

---

## 2b. Giá trị định danh (chốt ở T003)

Năm giá trị dưới đây là **hợp đồng giữa repo và máy đích**. Chúng xuất hiện ở nhiều nơi, và
lệch một chỗ là hỏng theo kiểu khó chẩn đoán, nên chúng được chốt một lần ở đây thay vì để
mỗi task tự đặt.

| # | Giá trị | Chốt là | Xuất hiện ở |
| --- | --- | --- | --- |
| a | Thư mục cài đặt | `/opt/a2matex-be-new` | workflow (`APP_DIR`), `vps-deploy.sh` dòng 12, máy đích |
| b | Tiền tố tên container | `a2matex-new-` | 4 `container_name` trong compose, 3 vị trí trong `vps-deploy.sh` |
| c | Tên tệp dấu | `.deploy-target` | đường dẫn đầy đủ: `/opt/a2matex-be-new/.deploy-target` |
| d | Nội dung tệp dấu | `a2matex-be-new` | tệp trên máy đích, một dòng, không khoảng trắng thừa |
| e | Tên bí mật chứa giá trị mong đợi | `VPS_TARGET_ID` | phạm vi **repository**, so với (d) ở bước 1 |

**(a) phải khác `/opt/a2matex`** (FR-003) và **(b) phải khác `a2matex-`** (FR-006) — đó là
giá trị mà `a2matex-be` đang dùng. Tên container phải khác kể cả khi hai hệ thống về sau nằm
chung một dự án.

**(c) + (d) + (e) là bộ ba không tách rời**: bước 1 đọc tệp (c) tại thư mục (a) trên máy
đích, rồi so nội dung với bí mật (e). Thiếu bất kỳ cái nào thì bước 1 không phải một phép
kiểm mà chỉ là một dòng mô tả.

**Vì sao (d) là tên repo chứ không phải một chuỗi ngẫu nhiên**: giá trị này không phải bí mật
— nó không bảo vệ chống kẻ tấn công, nó bảo vệ chống **nhầm lẫn**. Một người đọc tệp trên máy
phải biết ngay máy đó thuộc hệ thống nào. Một chuỗi ngẫu nhiên làm đúng việc chặn nhưng mất
hẳn khả năng đó.

---

## 3. Bí mật của quy trình tự động

Khai ở **phạm vi repository**, không phải cấp tổ chức.

| Tên | Nội dung | Bắt buộc |
| --- | --- | --- |
| địa chỉ máy đích | Địa chỉ IP tĩnh của máy | Có |
| tài khoản đăng nhập | Tài khoản dành riêng cho quy trình tự động | Có |
| khoá riêng | Khoá sinh riêng cho quy trình, **không** dùng lại khoá cá nhân | Có |
| cổng đăng nhập | Chỉ khai khi khác mặc định | Không |
| `VPS_TARGET_ID` | Giá trị đem so với nội dung tệp dấu trên máy — xem mục 2b | Có |

Thiếu bất kỳ giá trị bắt buộc nào → triển khai dừng ở bước 1.

---

## 4. Cấu hình trên máy đích

Tệp cấu hình production **chỉ tồn tại trên máy**, không bao giờ nằm trong mã nguồn. Tệp mẫu
trong repo liệt kê đầy đủ; dưới đây là những nhóm mà **sai sẽ chặn khởi động hoặc chặn triển
khai**:

| Nhóm | Triệu chứng khi sai |
| --- | --- |
| Còn bất kỳ giá trị giữ chỗ nào | Triển khai dừng ở bước 5, trước khi thay đổi gì |
| Thông tin đăng nhập mạng xã hội khai nửa cặp | **App từ chối khởi động** — chặn triển khai ở bước 9 |
| Danh sách địa chỉ chuyển hướng rỗng trong khi đã khai thông tin đăng nhập | App từ chối khởi động |
| Địa chỉ chuyển hướng không trùng cấu hình phía nhà cung cấp | App lên bình thường, nhưng **đăng nhập mạng xã hội thất bại** dù thông tin đăng nhập đúng |
| Thiếu tham số mã hoá trong chuỗi kết nối cơ sở dữ liệu | Bước đổi cấu trúc dữ liệu thất bại ở bước 6 |
| Không tin tưởng lớp proxy | App lên bình thường, nhưng **chống dò gom mọi người về một địa chỉ** và chặn nhầm tất cả |

Hai dòng cuối là loại nguy hiểm nhất: hệ thống **lên xanh** rồi mới hỏng ở tầng hành vi.

---

## 5. Điều kiện dừng

Triển khai PHẢI dừng, không tiếp tục, khi:

- Máy đích không mang đúng tệp dấu (bước 1)
- Cổng chất lượng đỏ (bước 2)
- Tệp cấu hình còn giá trị giữ chỗ (bước 5)
- Đổi cấu trúc dữ liệu thất bại (bước 6)
- Một dịch vụ không báo khoẻ trong thời hạn (bước 9)

Hai thao tác **không được phép làm hỏng một lần triển khai đã thành công**: dọn ảnh cũ, và
làm mới đường dẫn thu log.

---

## 6. Bề mặt mạng sau khi xong

| Cổng | Mở ra | Nội dung |
| --- | --- | --- |
| web | Internet | Chuyển hướng sang kênh mã hoá |
| web bảo mật | Internet | API |
| quản trị từ xa | Internet | Chỉ bằng khoá |
| cơ sở dữ liệu | **không mở** | Chỉ qua đường hầm từ máy cá nhân (FR-011) |
| bộ nhớ đệm | **không mở** | Chỉ trong mạng nội bộ của ngăn xếp |

So với trạng thái kế thừa, **một địa chỉ công khai biến mất**: giao diện quản trị hàng đợi —
vốn chỉ được bảo vệ bằng xác thực cơ bản và đọc được mọi nội dung thông điệp.
