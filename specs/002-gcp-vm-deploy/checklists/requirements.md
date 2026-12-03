# Specification Quality Checklist: Triển khai lên VM Google Cloud riêng

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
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
- [x] No implementation details leak into specification

## Kết quả chạy validation

**16/16 đạt.** Đã kiểm bằng cách quét tên công nghệ trong từng mục, không phải đọc lướt:

| Phép kiểm | Kết quả |
| --- | --- |
| Tên công nghệ trong **FR** (docker, caddy, github, gcloud, postgres, redis, kafka, ssh, rsync…) | **0** — mọi FR diễn đạt bằng năng lực: "dịch vụ quản lý riêng", "lớp proxy", "kho ảnh" |
| Tên công nghệ trong **user story** | 0 |
| Tên công nghệ trong **SC** | 1 — "HTTPS" ở SC-002 |
| FR trùng số | 0 |
| Marker `[NEEDS CLARIFICATION]` | 0 |

**Về HTTPS ở SC-002**: giữ lại có chủ đích. Đây là giao thức mà người dùng cuối quan sát
được (thanh địa chỉ có khoá, chứng chỉ không cảnh báo), không phải lựa chọn triển khai. Viết
tránh đi thành "kết nối được mã hoá" sẽ mơ hồ hơn mà không trung lập hơn.

### Vì sao spec này trung lập được, khác spec 001

Spec 001 phải mang theo chi tiết triển khai vì Nguyên tắc I–III của constitution bắt buộc
(xem Ghi chú 1 của checklist 001). Spec này thì không: ba FR chạm tới ràng buộc nền tảng —
FR-022 (cổng chất lượng), FR-023 (sinh quyền + xoá cache), FR-018 (thay đổi dữ liệu trước)
— đều diễn đạt được bằng **hành vi** thay vì tên công cụ, nên giữ được cả hai bên.

Chi tiết cụ thể (lệnh `gcloud`, tên tài nguyên, biến môi trường, cấu hình proxy) thuộc về
`plan.md` và tài liệu triển khai mà FR-033 yêu cầu.

### Vòng verify — đối chiếu spec với file thật

Checklist ở trên kiểm hình thức. Vòng này đối chiếu từng khẳng định trong spec với nội dung
thật của `deploy/`, `.github/workflows/deploy.yml` và `src/`. **Hai điểm sai, đã sửa.**

| # | Kiểm gì | Kết quả |
| --- | --- | --- |
| 1 | FR-010 nói cơ sở dữ liệu không chạy trên máy ứng dụng | ✅ đúng — cấu hình compose **không có** service cơ sở dữ liệu |
| 2 | Giả định "bỏ hẳn hàng đợi" là việc thật phải làm | ✅ đúng — có 3 service hàng đợi cộng một volume, nên đây là việc thật chứ không phải mô tả hiện trạng |
| 3 | FR-015 giữ yêu cầu trong lúc đổi phiên bản | ✅ đúng — lớp proxy đã cấu hình sẵn khoảng chờ |
| 4 | FR-017/018/019/020/021 (dừng khi thiếu cấu hình, đổi cấu trúc dữ liệu trước, kiểm sức khoẻ có hạn, dọn ảnh cũ, không chạy song song) | ✅ cả 5 đều đã có trong script và workflow |
| 5 | FR-022 cổng chất lượng chặn việc đẩy ảnh | ✅ đúng — thứ tự trong workflow là kiểm lỗi tĩnh → kiểm thử → mới dựng và đẩy |
| 6 | FR-016 ghi nhận địa chỉ thật qua proxy | ✅ đúng — cấu hình mẫu đã bật, và ứng dụng có đọc giá trị đó |
| 7 | FR-012 kết nối cơ sở dữ liệu mã hoá | ✅ đúng — chuỗi kết nối mẫu đã yêu cầu mã hoá |
| 8 | **FR-023 — sinh quyền và xoá bộ nhớ đệm** | ❌ **SAI**: spec viết "PHẢI được chạy" như thể quy trình tự làm. Thực tế script chạy trên máy đích **không gọi nó**, và nó nằm sau một công tắc chỉ bật khi có người chủ động gọi. Đây đúng là cái bẫy Nguyên tắc II mà constitution đã ghi lại sự cố thật → thêm **FR-023a** buộc spec phải chốt tự động hay thủ công |
| 9 | **Hai tiến trình phụ (định kỳ, hàng đợi)** | ❌ **SAI**: mục Out of Scope viết như thể chúng không có mặt. Thực tế cả hai **tự khởi động cùng hệ thống** và tự khởi động lại khi chết. Tính năng 001 không có việc định kỳ nào và không dùng hàng đợi → thêm **FR-036, FR-037**, và sửa lại mục Out of Scope |

**Vì sao hai lỗi này quan trọng hơn vẻ ngoài của chúng**: cả hai đều là loại "spec mô tả thứ
tôi tưởng, không phải thứ đang có". Lỗi số 8 nếu để nguyên thì người làm plan đọc FR-023 sẽ
cho rằng quy trình tự chạy, và mọi route mới trả lỗi từ chối cho tất cả — kể cả quản trị
viên — sau lần triển khai đầu tiên. Lỗi số 9 dẫn tới việc gỡ hàng đợi mà bỏ quên tiến trình
đọc hàng đợi, để lại một tiến trình chờ thứ không còn tồn tại.

Cả hai chỉ lộ ra khi **mở file ra đọc**, không lộ ra khi rà lại spec bằng mắt.

### Vòng verify 2 — đối chiếu spec **và plan** với file thật

Vòng 1 đối chiếu spec. Vòng này đối chiếu **cả plan**, và tập trung vào chính quyết định mà
vòng 1 tạo ra: đưa bước sinh quyền vào trình tự triển khai (FR-023a / research R6). Đọc mã
nguồn của hai bước khởi tạo dữ liệu, không chỉ đọc tên chúng. **Hai lỗ hổng, một chỗ thiếu
chính xác — đã sửa cả bốn.**

| # | Kiểm gì | Kết quả |
| --- | --- | --- |
| 10 | **Bước sinh quyền có chạy được trên hệ thống chưa khởi tạo không?** | ❌ **KHÔNG**. `getAdminSeedContext` trong `src/seed/create-permissions.ts` gọi `findFirstOrThrow` hai lần: một lần tìm vai trò quản trị, một lần tìm tài khoản mang vai trò đó. Lần triển khai đầu chạy trên cơ sở dữ liệu vừa tạo cấu trúc xong — **chưa có cái nào**. Quyết định R6, đưa nguyên trạng vào trình tự, sẽ làm **chính lần triển khai đầu tiên thất bại** → thêm **FR-038** |
| 11 | **Chạy lại bước khởi tạo vai trò có an toàn không?** | ❌ **KHÔNG**. `findOrCreateAdminUser` trong `src/seed/create-role.ts`: khi tài khoản quản trị đã tồn tại, nhánh `update` ghi đè `password` từ biến môi trường **và** ép `status` về đang-hoạt-động. Tức là nó **hoàn tác một thao tác thu hồi quyền** (FR-030) mà không để lại dấu vết. Spec chưa hề nhắc tới → thêm **FR-039** |
| 13 | **"Đưa bước sinh quyền vào trình tự" có đủ để nó chạy không?** | ❌ **KHÔNG**. Bước này nằm sau một **công tắc chọn nhóm** trong cấu hình ngăn xếp, và lệnh khởi động ở cuối script triển khai **không bật công tắc đó** — đã kiểm cả hai file. Thêm nó vào cấu hình rồi dừng lại sẽ cho kết quả **y hệt hiện trạng**: trình tự trông như đã có bước 7, nhưng bước 7 không chạy. Phải là **một lệnh gọi đích danh** → thêm **FR-040** |
| 12 | Plan nói "11 dịch vụ → 6" | ⚠️ **đúng nhưng gây hiểu nhầm**. Trong 6 dịch vụ còn lại, chỉ **3** chạy thường trực; 1 chạy một lần rồi thoát, và 2 chỉ chạy khi có người gọi tay. Con số 6 làm bề mặt vận hành trông lớn gấp đôi thực tế → ghi rõ cả bốn con số |

**Vì sao hai lỗ hổng này cùng một loại với lỗi số 8 của vòng 1**: lỗi 8 là "spec tưởng quy
trình tự chạy bước sinh quyền". Lỗi 10 là tầng sâu hơn của **chính cái sửa cho lỗi 8** —
bước đó không chỉ vắng mặt, nó còn **chưa chạy được** ở thời điểm cần chạy nhất. Sửa lỗi 8
mà không sửa lỗi 10 thì đổi một sự cố âm thầm (mọi route từ chối) lấy một sự cố ồn ào (lần
triển khai đầu đỏ, kèm thông báo "không tìm thấy bản ghi" không gợi ý gì về nguyên nhân).

Lỗi 11 nguy hiểm theo hướng ngược lại: nó **không bao giờ báo đỏ**. Một người vận hành chạy
lại bước khởi tạo vai trò "cho chắc" sẽ khôi phục quyền cho một tài khoản vừa bị thu hồi, và
không có gì trong log nói rằng điều đó vừa xảy ra.

**Đã sửa ở đâu**:

| Tài liệu | Thay đổi |
| --- | --- |
| `spec.md` | Thêm FR-038, FR-039, FR-040 (38 → **41 FR**); FR-038 buộc **in ra lý do** khi bỏ qua |
| `research.md` | R6 thêm **hai** mục "Điều kiện chặn" — thất bại lần đầu, và công tắc chọn nhóm; thêm **R6b** giải thích vì sao bước khởi tạo vai trò phải ở lại thủ công |
| `contracts/README.md` | Bước 7 ghi rõ "lệnh gọi riêng" + "bỏ qua có thông báo"; thêm hai ghi chú: bước khởi tạo vai trò **không** nằm trong trình tự, và bước 7 **không tự lên** cùng dịch vụ khác |
| `quickstart.md` | Mục D viết lại: bảng lần-đầu/các-lần-sau, lý do bước sinh quyền tự bỏ qua, và cảnh báo không chạy lại bước khởi tạo vai trò |
| `plan.md` | Con số dịch vụ chính xác; thêm sửa đổi bắt buộc trong `src/` và lệnh gọi riêng vào thứ tự triển khai; thêm **4** dòng vào bảng rủi ro |
| `data-model.md` | Bất biến 4 viết lại không còn ngoại lệ; bảng dịch vụ ghi rõ bước nào gọi tay, bước nào tự động |

**Lỗi 13 là tầng thứ ba của cùng một chỗ**, và đáng chú ý nhất vì nó lặp lại chính lỗi 8:

| Vòng | Phát hiện về bước sinh quyền |
| --- | --- |
| 1 | Spec tưởng nó tự chạy. Thực ra script **không gọi nó** → FR-023a |
| 2 | Sửa theo FR-023a thì nó **chưa chạy được** trên hệ thống rỗng → FR-038 |
| 2 | Và "đưa vào trình tự" theo nghĩa thông thường **vẫn không làm nó chạy** → FR-040 |

Nếu dừng ở FR-023a, kết quả là một trình tự trông đúng trên giấy và **không chạy trên máy** —
đúng hiện trạng mà lỗi 8 định sửa, chỉ khác là lần này ai cũng tin rằng nó đã được sửa.

Lỗi 10, 11, 13 chỉ lộ ra khi **đọc thân hàm và đọc cấu hình**, không lộ ra khi đọc tên hàm
hay đọc danh sách dịch vụ — đúng như lỗi 8 và 9 của vòng 1 chỉ lộ ra khi mở file. Đó là ranh
giới giữa hai vòng này và một lần rà soát bằng mắt.

## Ghi chú

### Ba quyết định do chủ repo chốt trước khi viết

1. **VM mới, tách hoàn toàn** khỏi `a2matex-be` — không dùng chung máy, không thay thế.
2. **Cơ sở dữ liệu quản lý riêng**, không chạy chung máy và không dùng chung với `a2matex-be`.
3. **Tên miền con** của tên miền `a2matex` sẵn có.

### Điều kiện biên quan trọng nhất của spec này

Phần lớn spec hạ tầng chỉ mô tả "dựng cái gì". Spec này có **hai mục tiêu ngang nhau**, và
mục tiêu thứ hai — làm cho việc triển khai nhầm sang máy của `a2matex-be` trở nên bất khả
thi — là thứ dễ bị bỏ quên nhất vì nó không tạo ra tính năng nhìn thấy được.

Đó là lý do nó được nâng thành **User Story 2 ở mức P1**, có FR riêng (FR-001 → FR-006) và
SC riêng (SC-001), thay vì nằm lẫn trong phần giả định. Rủi ro này **đang mở ngay lúc viết
spec**: workflow trong repo vẫn trỏ về máy production đang sống của `a2matex-be`, và job
triển khai chạy lệnh đồng bộ có xoá file ở đích.

### Giới hạn đã biết của người thực hiện

Công cụ dòng lệnh của nhà cung cấp đám mây **chưa được cài** trên máy đang làm việc và không
có phiên đăng nhập nào. Mọi thao tác tạo tài nguyên, trỏ tên miền, sinh khoá SSH và khai bí
mật trên kho mã đều phải do chủ repo thực hiện. Phần việc tự động hoá được là sửa cấu hình
trong repo và viết tài liệu.

## Trạng thái

**ĐẠT** — 16/16 hình thức, cộng **hai** vòng đối chiếu với file thật: vòng 1 sửa 2 điểm sai
trong spec, vòng 2 sửa 3 lỗ hổng và 1 chỗ thiếu chính xác trải trên spec, research, contracts,
quickstart, data-model và plan.

Spec hiện có **41 FR** và 10 SC. Plan đã qua Phase 0 và Phase 1. Sẵn sàng cho `/speckit-tasks`.
`/speckit-clarify` không cần thiết vì không còn marker nào.

**Một việc chuyển sang giai đoạn thực hiện**: FR-038 đòi một thay đổi trong
`src/seed/create-permissions.ts` — thay đổi duy nhất của feature này nằm ngoài `deploy/`,
`.github/` và `docs/`. Nó phải xong **trước** khi bước sinh quyền được đưa vào trình tự
triển khai, không phải sau.
