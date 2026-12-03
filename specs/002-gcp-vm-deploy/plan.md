# Implementation Plan: Triển khai lên VM Google Cloud riêng

**Branch**: `002-gcp-vm-deploy` *(chưa tạo — hiện ở `Auth`)* | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-gcp-vm-deploy/spec.md`

## Summary

Đưa hệ thống lên một máy Google Cloud riêng, tách hoàn toàn khỏi `a2matex-be`, và làm cho
việc triển khai nhầm sang máy của nó trở nên bất khả thi.

**Điểm xuất phát thuận lợi hơn vẻ ngoài**: toàn bộ `deploy/` và quy trình tự động đã được
mang sang và **dùng lại được**. Phần việc không phải viết lại hạ tầng, mà là **trỏ lại đích,
cắt bớt thứ không dùng, và bịt một lỗ hổng**.

**Phần việc thật sự** nằm ở bốn chỗ, xếp theo mức nguy hiểm nếu làm sai:

1. **Chặn triển khai nhầm.** Thao tác ghi có xoá file chạy **trước** script trên máy đích,
   nên phép kiểm phải là một bước riêng đứng trước nó. Đặt sai chỗ là đặt sau thiệt hại.
2. **Cắt hàng đợi và hai tiến trình không dùng.** Mỗi dịch vụ gỡ đi phải sửa đồng bộ **ba
   chỗ**, trong đó có một vòng lặp hardcode tên container mà nếu quên sẽ làm mọi lần triển
   khai báo đỏ **sau khi đã lên thành công**.
3. **Tự động hoá bước sinh quyền** — kèm một sửa đổi bắt buộc trong `src/`. Hiện là thủ công,
   và quên nó khiến mọi route trả lỗi từ chối cho tất cả, một triệu chứng rất dễ bị chẩn đoán
   nhầm thành lỗi phân quyền. Nhưng bước này hiện **ném lỗi khi hệ thống chưa khởi tạo**, nên
   tự động hoá nguyên trạng sẽ làm **lần triển khai đầu tiên thất bại** (FR-038).

   Bước khởi tạo vai trò thì **ngược lại — phải để thủ công** (FR-039): chạy lại nó đặt lại
   mật khẩu quản trị và **hoàn tác một thao tác thu hồi quyền**, không ghi lại gì.
4. **Viết tài liệu triển khai.** Hai tài liệu tương ứng của `a2matex-be` không được mang
   sang, nên hiện repo không có nguồn quy trình nào.

Ngoại trừ một thay đổi ở mục 3, toàn bộ feature nằm trong `deploy/`, `.github/` và `docs/`.

## Technical Context

**Nền tảng đích**: máy ảo Linux trên Google Cloud, một instance, sau một lớp proxy tự quản lý
chứng chỉ

**Ngăn xếp chạy trên máy**: Docker Compose — sau feature này còn **6 dịch vụ khai báo** (hiện
11), trong đó chỉ **3 chạy thường trực**; 1 chạy một lần rồi thoát, 2 chỉ chạy khi gọi tay

**Cơ sở dữ liệu**: dịch vụ quản lý riêng, địa chỉ nội bộ, bắt buộc mã hoá. **Không nằm trong
ngăn xếp** — đã kiểm, cấu hình compose không có service nào cho nó

**Quy trình tự động**: GitHub Actions — dựng ảnh, đẩy lên kho ảnh, đăng nhập máy đích qua SSH

**Vùng và cỡ máy**: vùng gần Việt Nam nhất; cỡ nhỏ là đủ vì cơ sở dữ liệu nằm ngoài máy và
không dựng ảnh trên máy

**Ràng buộc**:
- Thao tác đồng bộ có **xoá file thừa** ở đích, và nó chạy **trước** script trên máy đích
- Tên container **hardcode** ở hai nơi: cấu hình compose và vòng lặp chờ sức khoẻ
- Bí mật cùng tên có thể tồn tại ở cấp tổ chức và bị thừa hưởng
- Công cụ dòng lệnh đám mây **chưa cài** trên máy phát triển, không có phiên đăng nhập

**Quy mô**: một tổ chức, hàng chục đến hàng trăm tài khoản; một máy là đủ

## Constitution Check

*GATE: phải đạt trước Phase 0. Kiểm lại sau Phase 1.*

| Nguyên tắc | Trạng thái | Bằng chứng |
| --- | --- | --- |
| **I — Ranh giới xác thực bằng Zod** | ✅ Đạt | Không thêm biến cấu hình mới; 10 biến của tính năng 001 đã qua schema và đã có trong tệp mẫu production |
| **II — Route nào, Permission nấy** | ✅ Đạt, **và được củng cố** | Plan này chuyển bước sinh quyền từ thủ công thành tự động (research R6) — tức là siết chặt hơn trạng thái hiện tại |
| **III — Migration đi trước** | ✅ Đạt | Không đổi cấu trúc dữ liệu. Thứ tự "đổi dữ liệu xong mới khởi động phiên bản mới" đã có trong script và được giữ |
| **IV — Cổng chất lượng** | ✅ Đạt | Thứ tự trong quy trình là kiểm lỗi tĩnh → kiểm thử → mới dựng và đẩy ảnh; không đụng tới |
| **V — Quyết định hạ tầng rõ ràng** | ✅ Đạt | Chính spec này. Ba quyết định chặn đã hỏi và chốt trước khi viết |
| **VI — Đơn giản / YAGNI** | ✅ Đạt, **và được củng cố** | Plan **gỡ** 5 dịch vụ không dùng chứ không thêm gì. Thành phần mới duy nhất là tệp dấu máy đích — một tệp văn bản một dòng |

**Kiểm lại sau Phase 1**: không phát sinh vi phạm. Thiết kế **giảm** bề mặt so với hiện
trạng: bớt 5 dịch vụ, bớt một địa chỉ công khai, bớt một bước thủ công dễ quên.

## Project Structure

### Documentation (this feature)

```text
specs/002-gcp-vm-deploy/
├── spec.md               # Đặc tả (41 FR, đã qua 2 vòng đối chiếu với file thật)
├── plan.md               # Tài liệu này
├── research.md           # Phase 0 — 10 quyết định
├── data-model.md         # Phase 1 — bản kê tài nguyên và bề mặt cấu hình
├── quickstart.md         # Phase 1 — trình tự dựng và phép kiểm từng bước
├── contracts/
│   └── README.md         # Phase 1 — điểm kích hoạt, bí mật, điều kiện dừng
├── checklists/
│   └── requirements.md   # Validation + 2 vòng đối chiếu (6 điểm sai đã sửa)
└── tasks.md              # Phase 2 — do /speckit-tasks sinh
```

### Tệp sẽ thay đổi

```text
.github/workflows/deploy.yml     # thêm bước kiểm tra trước; đổi thư mục cài đặt; trigger giữ thủ công
src/seed/create-permissions.ts   # chịu được hệ thống chưa khởi tạo (FR-038) — thay đổi DUY NHẤT trong src/
deploy/
├── docker-compose.prod.yaml     # gỡ 5 dịch vụ + 1 volume; đổi tiền tố tên container
├── Caddyfile                    # gỡ khối cấu hình của giao diện hàng đợi
└── vps-deploy.sh                # sửa vòng lặp chờ sức khoẻ; thêm LỆNH GỌI RIÊNG cho bước sinh quyền (FR-040)
docs/
└── deployment-runbook.md        # MỚI — repo hiện không có tài liệu triển khai nào
.env.production.example          # đã bổ sung 10 biến của tính năng 001
```

**Structure Decision**: giữ nguyên cách tổ chức của `deploy/`. Nó đã chạy production ở
`a2matex-be` và cấu trúc không phải vấn đề — đích đến mới là vấn đề. Viết lại sẽ đánh mất
những chi tiết đã trả giá để học, như việc dọn ảnh cũ hay việc làm mới đường dẫn thu log sau
mỗi lần thay container.

## Complexity Tracking

Không có vi phạm cần biện minh. Plan này **giảm** độ phức tạp ở mọi hướng:

| Trước | Sau |
| --- | --- |
| 11 dịch vụ khai báo | 6 |
| — trong đó **chạy thường trực** | 6 → **3** (bộ nhớ đệm, ứng dụng, lớp proxy) |
| — chạy một lần rồi thoát | 1 (đổi cấu trúc dữ liệu) |
| — chỉ chạy khi gọi tay | 2 (hai bước khởi tạo dữ liệu) |
| 2 địa chỉ công khai | 1 |
| Bước sinh quyền thủ công, dễ quên | Tự động, có xử lý trường hợp chưa khởi tạo |
| 0 tài liệu triển khai | 1 runbook của riêng repo |

Thành phần mới duy nhất là **tệp dấu máy đích**: một tệp văn bản một dòng, do người vận hành
tạo một lần. Nó tồn tại vì không có cách nào khác làm cho FR-001 thành sự thật mà không phụ
thuộc vào trí nhớ con người.

## Thứ tự triển khai

`/speckit-tasks` sẽ chia nhỏ; đây là **ràng buộc thứ tự** mà việc chia nhỏ phải tôn trọng.

```
1. Chặn triển khai nhầm                 ← LÀM TRƯỚC TIÊN
   └─ bước kiểm tra trước trong quy trình, đứng TRƯỚC bước đồng bộ;
      đổi thư mục cài đặt; giữ trigger thủ công

2. Cắt thành phần không dùng            ← sửa đồng bộ BA chỗ cho mỗi dịch vụ
   ├─ cấu hình compose: gỡ 5 dịch vụ + volume, đổi tiền tố tên container
   ├─ vòng lặp chờ sức khoẻ: bỏ tên đã gỡ, đổi theo tiền tố mới
   └─ lớp proxy: gỡ khối của giao diện hàng đợi

3. Tự động hoá bước sinh quyền          ← sau bước đổi dữ liệu, trước chờ sức khoẻ
   ├─ SỬA `src/seed/create-permissions.ts`: bỏ qua khi hệ thống chưa khởi
   │  tạo VÀ in ra lý do, thay vì ném lỗi (FR-038) — LÀM TRƯỚC bước dưới
   ├─ Gọi bước này bằng LỆNH RIÊNG trong script, không trông chờ lệnh khởi
   │  động (FR-040) — nó nằm sau một công tắc mà lệnh đó không bật
   └─ KHÔNG đưa bước khởi tạo vai trò vào trình tự (FR-039)

4. Tài liệu triển khai                  ← viết song song được với 1–3

5. Dựng hạ tầng (CHỦ REPO)              ← cần 1–4 xong để làm theo
   └─ dự án, địa chỉ tĩnh, máy, tường lửa, tên miền, cơ sở dữ liệu,
      tệp dấu, bí mật, tệp cấu hình

6. Triển khai tay lần đầu + kiểm chứng  ← đặc biệt là phép thử "từ chối máy sai"

7. Bật trigger tự động                  ← CHỈ sau khi 6 đạt
```

**Vì sao bước 1 đi trước**: cửa sổ nguy hiểm đang mở ngay lúc này. Mọi việc khác có thể chờ;
việc này thì không.

**Vì sao bước 7 đi cuối**: bật tự động trước khi chứng minh được máy đích đúng là lặp lại
chính xác tình huống đã khiến trigger bị gỡ — chỉ khác là lần này không ai kịp can thiệp.

## Rủi ro đã biết

| Rủi ro | Dấu hiệu | Giảm thiểu |
| --- | --- | --- |
| Đặt phép kiểm máy đích **sau** bước đồng bộ | Phép kiểm chạy, báo đúng, nhưng file ở đích đã bị ghi đè | Ràng buộc thứ tự ở `contracts/`: bước 1 phải trước bước 4 |
| Gỡ dịch vụ mà quên vòng lặp chờ sức khoẻ | Mọi lần triển khai báo đỏ **sau khi** phiên bản mới đã lên | Ghi thành "ba chỗ phải sửa đồng bộ" ở `data-model.md`; đưa vào bảng triệu chứng ở `quickstart.md` |
| Quên tin tưởng lớp proxy | Hệ thống **lên xanh**, nhưng chống dò gom mọi người về một địa chỉ và chặn nhầm tất cả | Phép thử E4 ở `quickstart.md` — không có cách phát hiện nào khác |
| Địa chỉ chuyển hướng không khớp phía nhà cung cấp | Hệ thống lên xanh, đăng nhập mạng xã hội thất bại dù thông tin đăng nhập đúng | Đã gặp thật khi thử ở môi trường phát triển; ghi vào bảng triệu chứng |
| Bí mật cấp tổ chức được thêm lại về sau | Triển khai âm thầm đổi đích | Tệp dấu (bước 1) không phụ thuộc vào việc ai khai bí mật ở đâu |
| Trỏ tên miền sau khi triển khai | Hệ thống lên nhưng không phục vụ được kênh mã hoá | Thứ tự bắt buộc ở `quickstart.md` mục A3 |
| Thêm bước sinh quyền vào danh sách dịch vụ rồi dừng ở đó | Trình tự **trông như** đã có bước 7, nhưng nó nằm sau một công tắc mà lệnh khởi động không bật → kết quả y hệt hiện trạng, mọi route từ chối tất cả | FR-040; `contracts/` bước 7 ghi rõ "lệnh gọi riêng" |
| Bỏ qua im lặng khi hệ thống chưa khởi tạo | Triển khai **xanh vĩnh viễn** trong khi không route nào có quyền — không có gì báo đỏ ở bất kỳ đâu | FR-038 buộc in ra lý do bỏ qua; `quickstart.md` mục D buộc chạy tay một lần |
| Tự động hoá bước sinh quyền mà không sửa phần xử lý hệ thống chưa khởi tạo | **Lần triển khai đầu tiên thất bại**, báo "không tìm thấy bản ghi" — không gợi ý gì về nguyên nhân thật | FR-038; research R6 mục "Điều kiện chặn" |
| Chạy lại bước khởi tạo vai trò để "cho chắc" | Mật khẩu quản trị bị đặt lại, và một tài khoản **đã bị thu hồi quyền được khôi phục âm thầm** | FR-039; cảnh báo ở `quickstart.md` mục D |
