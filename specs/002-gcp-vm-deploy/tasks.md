---
description: "Task list for feature 002 — Triển khai lên VM Google Cloud riêng"
---

# Tasks: Triển khai lên VM Google Cloud riêng

**Input**: `specs/002-gcp-vm-deploy/` — [spec.md](./spec.md) (41 FR, 10 SC) · [plan.md](./plan.md) · [research.md](./research.md) · [data-model.md](./data-model.md) · [contracts/](./contracts/README.md) · [quickstart.md](./quickstart.md)

**Tests**: Feature này **không sinh task viết test tự động**. Nó không thêm mã ứng dụng ngoài
một sửa đổi ở `src/seed/create-permissions.ts`; mọi thứ còn lại là cấu hình hạ tầng, và cách
duy nhất chứng minh nó đúng là **chạy thật rồi quan sát** — các phép kiểm E1→E6 trong
`quickstart.md`. Những phép kiểm đó xuất hiện ở đây dưới dạng task thường.

**Tổ chức**: Theo user story, nhưng với **một ngoại lệ có chủ đích** — xem Phase 2.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: chạy song song được (khác file, không phụ thuộc task chưa xong)
- **[Story]**: US1…US6 theo spec
- **(CHỦ REPO)**: task cần quyền trên tài khoản đám mây / kho mã. `gcloud` **chưa cài** trên
  máy phát triển và không có phiên đăng nhập, nên những task này không tự động hoá được.

---

## ⚠️ Đọc trước khi bắt đầu

`.github/workflows/deploy.yml` **hiện trỏ về VPS production đang sống của `a2matex-be`**:

```yaml
24:  APP_DIR: /opt/a2matex
127:  rsync -az --delete ... deploy/ "$VPS_USER@$VPS_HOST:$APP_DIR/deploy/"
```

Thứ duy nhất đang chặn là trigger `push` đã bị gỡ. Bấm "Run workflow" bằng tay sẽ ghi đè lên
backend đang phục vụ người dùng thật.

**KHÔNG chạy workflow này — bằng tay hay cách nào khác — cho tới khi T008 xong.**

---

## Phase 1: Setup

**Mục đích**: chốt các giá trị mà mọi task sau đều tham chiếu, và ghi lại trạng thái nền để
sau này chứng minh được thay đổi nào là của feature này.

- [x] T001 Tạo nhánh `deploy` từ `Auth` (feature 001 chưa merge vào `main`, nên nhánh phải mọc từ `Auth` để có `.env.production.example` đã bổ sung 10 biến)
- [x] T002 [P] Ghi lại trạng thái nền vào `specs/002-gcp-vm-deploy/checklists/baseline.md`: số service trong `deploy/docker-compose.prod.yaml` (11), danh sách `container_name` (9), 3 vị trí hardcode `a2matex-*` trong `deploy/vps-deploy.sh` (dòng 103, 113, 130), và `APP_DIR` hiện tại. Chỉ đọc, không sửa gì
- [x] T003 Chốt và ghi **5** định danh vào `specs/002-gcp-vm-deploy/contracts/README.md` mục mới "Giá trị định danh". Không chốt đủ cả 5 thì T004 không viết được:

  | # | Giá trị | Ràng buộc | Dùng ở |
  | --- | --- | --- | --- |
  | a | `APP_DIR` mới | Khác `/opt/a2matex` (FR-003) | T004, T005, T026 |
  | b | Tiền tố `container_name` | Khác `a2matex-` (FR-006) | T011, T014 |
  | c | **Tên tệp dấu** | Đường dẫn tuyệt đối = `<APP_DIR>/<tên tệp>` | T004, T026 |
  | d | **Nội dung tệp dấu** | Chuỗi định danh của hệ thống này | T004, T026 |
  | e | **Tên secret** chứa giá trị mong đợi | Khai ở phạm vi repository (FR-002) | T004, T027 |

  **(c), (d), (e) là bộ ba không tách rời**: T004 đọc tệp ở (c) trên máy đích rồi so với secret (e); nếu (e) chưa có tên thì T004 chỉ là một câu mô tả, không phải một step chạy được

**Checkpoint**: ba giá trị đã chốt; mọi task sau tham chiếu chúng thay vì tự đặt.

---

## Phase 2: Foundational (⚠️ BLOCKING — làm trước mọi thứ khác)

**Mục đích**: đóng cửa sổ nguy hiểm đang mở, và viết tài liệu mà chủ repo cần để làm Phase 3.

**Ngoại lệ có chủ đích**: phần cơ chế của **US2** nằm ở đây chứ không ở phase riêng của nó.
Lý do: nó chặn *mọi* story — không story nào được phép chạy một lần triển khai trước khi cơ
chế này tồn tại. Phần **chứng minh** US2 (phép thử từ chối máy sai) ở lại Phase 4, vì nó cần
một máy thật để từ chối, mà máy đó chỉ có sau Phase 3.

**Hai ràng buộc thứ tự, cả hai đều dễ làm ngược**:

1. **T004 phải đứng TRƯỚC T006 về mặt vị trí trong file** — thao tác ghi xảy ra ở step đồng bộ,
   nên một phép kiểm đặt sau đó là đặt sau thiệt hại.
2. **T005 phải làm TRƯỚC T004 về mặt thời gian** — T004 đọc tệp dấu tại `$APP_DIR`. Nếu
   `APP_DIR` vẫn là `/opt/a2matex` lúc T004 ra đời, phép kiểm đi đọc **thư mục trên máy của
   `a2matex-be`**, nơi tệp dấu không bao giờ tồn tại. Kết quả là fail-closed nên vô hại, nhưng
   người sửa tiếp theo rất dễ "chữa" bằng cách trỏ phép kiểm về đường dẫn cũ — và lúc đó bạn
   có một cơ chế bảo vệ đang xác minh **nhầm máy**.

- [x] T005 Đổi `APP_DIR` ở `.github/workflows/deploy.yml` dòng 24 từ `/opt/a2matex` sang giá trị (a) chốt ở T003, và đổi giá trị mặc định tương ứng ở `deploy/vps-deploy.sh` dòng 12 (`APP_DIR="${APP_DIR:-/opt/a2matex}"`) — hai chỗ phải khớp, nếu lệch thì script chạy đúng máy nhưng sai thư mục (FR-003). **Làm task này trước T004**
- [x] T004 Thêm step `Verify deploy target` vào `.github/workflows/deploy.yml`, **chèn giữa step `Configure SSH` (dòng 110) và step `Copy deploy files to VPS` (dòng 121)**. Step chạy SSH **chỉ đọc**, không ghi gì: đọc `<APP_DIR>/<tên tệp dấu>` (giá trị a + c ở T003) trên máy đích, so với secret (e), `exit 1` kèm thông báo rõ nếu lệch, thiếu tệp, hoặc thiếu secret. Vị trí trong file là điểm quan trọng nhất của cả feature — thao tác ghi xảy ra ở step kế tiếp (FR-001, contracts bước 1 trước bước 4)
- [x] T006 Giới hạn phạm vi xoá của `rsync` ở `.github/workflows/deploy.yml` dòng 127–129: cờ `--delete` chỉ được tác động trong `$APP_DIR/deploy/`, không được lan ra ngoài (FR-004)
- [x] T007 Cập nhật khối chú thích đầu `.github/workflows/deploy.yml` (dòng 1–7): mô tả hiện tại nói trigger bị gỡ vì repo còn trỏ về `a2matex-be` — sau T004–T006 lý do đã đổi. Viết lại thành: trigger vẫn thủ công cho tới khi phép thử từ chối máy sai (T030) đạt (FR-005). **Không** thêm lại trigger `push` ở task này
- [x] T008 [P] Viết `docs/deployment-runbook.md` (thư mục `docs/` **chưa tồn tại**, phải tạo). Đủ 6 mục theo FR-033 và `quickstart.md`: trình tự dựng hạ tầng, bảng bí mật phải khai ở **phạm vi repository**, cách tạo tệp dấu, trình tự triển khai 10 bước, bảng triệu chứng → nguyên nhân, và quy trình quay lui kèm cảnh báo thay đổi cấu trúc dữ liệu **không** tự quay lui. Phải có **cảnh báo FR-039**: không chạy lại bước khởi tạo vai trò, vì nó đặt lại mật khẩu quản trị và khôi phục âm thầm một tài khoản đã bị thu hồi quyền

**Checkpoint**: workflow không còn khả năng chạm vào máy của `a2matex-be`. Chủ repo đã có tài
liệu để bắt đầu dựng hạ tầng. Từ đây mới được phép nghĩ tới việc chạy triển khai.

---

## Phase 3: User Story 1 — Dựng máy và đưa hệ thống lên lần đầu (P1) 🎯 MVP

**Goal**: một máy ảo mới trong dự án đám mây riêng, phục vụ qua HTTPS với chứng chỉ hợp lệ,
và tài khoản quản trị đầu tiên đăng nhập được.

**Independent Test**: gọi endpoint kiểm tra sức khoẻ qua tên miền bằng HTTPS → thành công;
đăng nhập bằng tài khoản quản trị do bước khởi tạo dữ liệu tạo ra.

### 3a. Cắt thành phần không dùng — BẮT BUỘC trước lần triển khai đầu

> **Vì sao đây là điều kiện chặn, không phải việc dọn dẹp**: `deploy/vps-deploy.sh` dòng 30
> dừng triển khai nếu `.env.production` còn bất kỳ chuỗi `CHANGE_ME` nào. Mà
> `.env.production.example` dòng 143 và 149 là `KAFKA_UI_USER=CHANGE_ME_...` và
> `KAFKA_UI_PASSWORD_HASH=CHANGE_ME_...`. Giữ giao diện quản trị hàng đợi nghĩa là **phải
> sinh một mật khẩu thật cho một giao diện không ai dùng**, hoặc lần triển khai đầu **không
> bao giờ chạy qua được dòng 30**.

- [x] T009 [US1] Gỡ 5 service khỏi `deploy/docker-compose.prod.yaml`: `kafka` (dòng 43), `kafka-init` (dòng 93), `cron` (dòng 167), `consumer` (dòng 204), `kafka-ui` (dòng 241); gỡ volume `kafka-data` (dòng 325). Còn lại **6 service khai báo**: `redis`, `migrate`, `app`, `caddy`, `seed-roles`, `seed-permissions` (FR-013 → FR-015, FR-036, FR-037)
- [x] T010 [US1] Gỡ `depends_on` và mọi tham chiếu còn sót tới service đã gỡ trong `deploy/docker-compose.prod.yaml` — `app` và `caddy` có thể còn trỏ tới `kafka`/`kafka-ui`. Xác minh bằng `docker compose -f deploy/docker-compose.prod.yaml config` chạy sạch
- [x] T011 [US1] Đổi tiền tố 4 `container_name` còn lại trong `deploy/docker-compose.prod.yaml` sang giá trị chốt ở T003: dòng 19 (`redis`), 132 (`migrate`), 146 (`app`), 266 (`caddy`) (FR-006)
- [x] T012 [US1] [P] Gỡ khối site của giao diện quản trị hàng đợi khỏi `deploy/Caddyfile` (dòng 28–45, khối `{$KAFKA_UI_DOMAIN}`). Giữ nguyên khối `{$APP_DOMAIN}` kể cả `lb_try_duration 20s` — nó là thứ giữ yêu cầu trong lúc đổi phiên bản (FR-015)
- [x] T013 [US1] Gỡ hai khối Kafka khỏi `deploy/vps-deploy.sh`: `Starting Kafka broker` (dòng 72–82) và `Provisioning Kafka topics` (dòng 84–90). Giữ nguyên khối `migrate` ở dòng 61–70 — cơ chế khôi phục ghim ảnh khi thất bại ở đó là thứ phải giữ (FR-018)
- [x] T014 [US1] Sửa **cả 3 vị trí hardcode** `a2matex-*` trong `deploy/vps-deploy.sh`: dòng 103 (vòng lặp chờ sức khoẻ — bỏ `a2matex-kafka`, `a2matex-cron`, `a2matex-consumer`, chỉ còn container ứng dụng với tiền tố mới), dòng 113 (`docker logs a2matex-migrate`), dòng 130 (`docker inspect a2matex-app` cho đường dẫn thu log). Bỏ sót dòng 103 làm **mọi lần triển khai treo tới hết thời hạn rồi báo đỏ, sau khi phiên bản mới đã lên thành công**; bỏ sót dòng 130 làm việc thu log âm thầm ngừng (research R4)
- [x] T015 [US1] Cập nhật dòng chú thích 97–101 của `deploy/vps-deploy.sh` cho khớp danh sách container mới — hiện nó nói "Kafka, the API, cron, and consumer"
- [x] T016 [US1] [P] Gỡ toàn bộ biến `KAFKA_*` khỏi `.env.production.example` (dòng 120–149). **Đã kiểm an toàn**: trong `src/shared/config.ts` dòng 52–59, mọi biến `KAFKA_*` đều `.optional()` hoặc có `.default()` — `KAFKA_ENABLED` dùng `booleanString` với `.default('false')` — nên lược chúng đi không làm schema Zod thất bại lúc khởi động (Nguyên tắc I)

### 3b. Bước khởi tạo quyền — hai sửa đổi, thứ tự bắt buộc

- [x] T017 [US1] **FR-038** — sửa `getAdminSeedContext` trong `src/seed/create-permissions.ts` (dòng 162–187): hai lệnh `findFirstOrThrow` ở dòng 163 và 170 **ném lỗi trên cơ sở dữ liệu chưa khởi tạo**. Đổi sang `findFirst`, và khi thiếu vai trò quản trị hoặc tài khoản mang vai trò đó thì **in ra lý do rồi thoát với mã thành công**, không ném lỗi. Theo đúng khuôn mẫu đã có sẵn trong cùng file ở `syncSelfServicePermissions` (dòng 280–287: `if (!role) { console.warn(...); return; }`). Sửa `bootstrap()` (dòng 383–396) để bỏ qua cả 4 bước đồng bộ khi ngữ cảnh rỗng. **Thông báo phải nhìn thấy trong log triển khai** — bỏ qua im lặng biến sự cố thành trạng thái xanh vĩnh viễn. Đây là **thay đổi duy nhất của feature này trong `src/`**
- [x] T018 [US1] **FR-040** — thêm lệnh gọi đích danh bước sinh quyền vào `deploy/vps-deploy.sh`, **sau** `compose up -d --remove-orphans` (dòng 93) và **trước** vòng lặp chờ sức khoẻ. **Đã kiểm**: `seed-permissions` khai `profiles: ['seed']` (compose dòng 309), nên `compose up -d` **không khởi động nó** — thêm vào danh sách service là chưa đủ, phải gọi riêng kiểu `compose run --rm seed-permissions`. Thất bại ở bước này **không được** làm hỏng một lần triển khai đã lên thành công (FR-023a)
- [x] T019 [US1] Xác nhận `seed-roles` **KHÔNG** được thêm vào `deploy/vps-deploy.sh` (FR-039). Đây là task kiểm tra có chủ đích, không phải task viết mã: `grep -n 'seed-roles' deploy/vps-deploy.sh` phải trả về rỗng

### 3c. Cổng chất lượng cục bộ

- [x] T020 [US1] Chạy `npm run lint && npm test && npm run build` cục bộ. T017 chạm vào `src/`, nên cổng chất lượng phải xanh **trước** khi chủ repo bắt đầu dựng hạ tầng (Nguyên tắc IV)
- [x] T021 [US1] Chạy `docker compose -f deploy/docker-compose.prod.yaml config` để xác nhận cấu hình còn hợp lệ sau T009–T011, và đếm lại: **6 service**, trong đó 3 có `restart: unless-stopped` và không có `profiles`

### 3d. Dựng hạ tầng (CHỦ REPO — theo `quickstart.md` mục A, B)

- [ ] T022 [US1] (CHỦ REPO) Tạo dự án đám mây riêng, bật thanh toán (FR-007) — `quickstart.md` mục Trước khi bắt đầu
- [ ] T023 [US1] (CHỦ REPO) Tạo địa chỉ IP tĩnh **trước** khi tạo máy, rồi tạo máy ảo và luật tường lửa với tên khác tài nguyên của `a2matex-be` (FR-006, FR-008, FR-009) — `quickstart.md` A1, A2
- [ ] T024 [US1] (CHỦ REPO) Trỏ bản ghi tên miền con về IP tĩnh và **chờ phân giải xong**. Thứ tự này không đảo được: nhà cung cấp chứng chỉ xác minh quyền sở hữu bằng cách truy cập tên miền — `quickstart.md` A3
- [ ] T025 [US1] (CHỦ REPO) Tạo thể hiện cơ sở dữ liệu quản lý **riêng**, địa chỉ nội bộ, bắt buộc mã hoá, bật sao lưu tự động (FR-010 → FR-012, FR-032) — `quickstart.md` A4
- [ ] T026 [US1] (CHỦ REPO) Tạo tệp dấu máy đích trong `$APP_DIR` với nội dung chốt ở T003 (FR-001) — `quickstart.md` B1
- [ ] T027 [US1] (CHỦ REPO) Khai bí mật ở **phạm vi repository**, không phải cấp tổ chức, theo bảng ở `contracts/README.md` mục 3 (FR-002) — `quickstart.md` B2
- [ ] T028 [US1] (CHỦ REPO) Tạo `.env.production` trên máy từ `.env.production.example` (đã gỡ `KAFKA_*` ở T016), điền hết giá trị giữ chỗ. Kiểm trước bằng `grep CHANGE_ME` → rỗng; nếu không, triển khai dừng ở bước 5 **sau** khi đã đồng bộ tệp (FR-017) — `quickstart.md` B3

### 3e. Triển khai đầu và khởi tạo dữ liệu

- [ ] T029 [US1] Kích hoạt triển khai **bằng tay**. Khi lỗi, đối chiếu bảng triệu chứng ở `quickstart.md` mục C — mỗi bước hỏng cho một triệu chứng khác nhau. Mong đợi ở bước 7: một dòng báo **bỏ qua vì hệ thống chưa khởi tạo** (T017). Nếu **không thấy dòng nào** cho bước 7, đó là T018 chưa đúng, không phải lỗi phân quyền
- [ ] T030 [US1] (CHỦ REPO) Chạy khởi tạo vai trò **một lần bằng tay** (`npm run seed:roles` trong container). Kiểm: đúng **một** tổ chức đang hoạt động — nhiều hơn một làm **mọi cửa đăng nhập trả lỗi dịch vụ** — hai vai trò hệ thống, một tài khoản quản trị (FR-029). **Chạy đúng một lần, không chạy lại** (FR-039)
- [ ] T031 [US1] Chạy sinh quyền **một lần bằng tay** (`npm run seed:permissions`), sau T030. Từ lần triển khai sau, T018 lo việc này tự động
- [ ] T032 [US1] Kiểm chứng E1: gọi endpoint sức khoẻ qua tên miền bằng HTTPS → thành công, chứng chỉ không cảnh báo; gọi bằng HTTP → được chuyển hướng. Đăng nhập bằng tài khoản quản trị (SC-002)
- [ ] T033 [US1] Kiểm chứng E4 — **phép kiểm dễ bỏ sót nhất**: gõ sai mật khẩu nhiều lần từ **hai địa chỉ khác nhau**; địa chỉ thứ hai **không được bị phạt** vì hành vi của địa chỉ thứ nhất. Sai điều này thì cơ chế chống dò của tính năng 001 gom mọi người về địa chỉ của lớp proxy và chặn nhầm tất cả — mà hệ thống vẫn **lên xanh**, nên không có cách phát hiện nào khác (FR-016, SC-010, bất biến 6)

**Checkpoint**: US1 xong. Hệ thống phục vụ thật. Đây là MVP — dừng được ở đây.

---

## Phase 4: User Story 2 — Không thể triển khai nhầm (P1)

**Goal**: chứng minh cơ chế dựng ở Phase 2 **thật sự hoạt động**, không chỉ tồn tại trong cấu hình.

**Independent Test**: trỏ cấu hình về một máy không thuộc hệ thống này rồi chạy triển khai →
bị từ chối, và **không lệnh nào được thực thi trên máy đó**.

- [ ] T034 [US2] Kiểm chứng E2 (SC-001): tạm trỏ `VPS_HOST` về một máy khác rồi kích hoạt triển khai. **Đạt khi**: dừng ở step `Verify deploy target` (T004), và **không phiên đăng nhập mới nào** xuất hiện trong log của máy đó. Đây là phép kiểm quan trọng nhất của cả feature. Làm **một lần**, ngay sau T032 — `quickstart.md` E2

  > ⚠️ **Đích của phép thử phải là một máy dùng-một-lần hoặc một địa chỉ không tồn tại — TUYỆT ĐỐI không phải máy của `a2matex-be`.** Trỏ về máy thật nghe có vẻ "kiểm cho sát", nhưng phép thử này tồn tại chính vì ta chưa biết chắc T004 đúng. Nếu T004 có lỗi, phép thử **trở thành** sự cố mà nó định ngăn.
- [ ] T035 [US2] Kiểm chứng kịch bản 2 của US2: máy đích đúng nhưng `APP_DIR` sai → triển khai phải **dừng**, không được tự tạo thư mục mới rồi đồng bộ vào đó
- [ ] T036 [US2] Ghi kết quả T034 và T035 vào `docs/deployment-runbook.md`, kèm ngày chạy. Một cơ chế bảo vệ chưa được chứng minh là một cơ chế chưa tồn tại

**Checkpoint**: US2 xong. Từ đây mới được phép bật tự động.

---

## Phase 5: User Story 3 — Triển khai tự động (P2)

**Goal**: mỗi lần nhánh triển khai nhận thay đổi, hệ thống tự kiểm tra chất lượng, dựng ảnh, đưa lên máy.

**Independent Test**: đẩy một thay đổi nhỏ lên nhánh triển khai → quy trình chạy, phiên bản mới phục vụ sau vài phút.

**⚠️ Phase này CHỈ bắt đầu sau khi T034 đạt.** Bật tự động trước khi chứng minh được máy đích
đúng là lặp lại chính xác tình huống đã khiến trigger bị gỡ — chỉ khác là lần này không ai kịp can thiệp.

- [ ] T037 [US3] Thêm lại trigger `push` vào `.github/workflows/deploy.yml` cho nhánh triển khai, và cập nhật chú thích đầu file lần cuối (FR-005)
- [ ] T038 [US3] Kiểm chứng SC-009: đẩy một thay đổi nhỏ → quy trình chạy, phiên bản mới phục vụ trong dưới 10 phút
- [ ] T039 [US3] Kiểm chứng kịch bản 1 của US3: làm cổng chất lượng đỏ có chủ đích → quy trình dừng và **không ảnh nào được đẩy lên kho ảnh** (FR-022)
- [ ] T040 [US3] Kiểm chứng kịch bản 3: trong lúc triển khai, gọi API → yêu cầu được giữ lại trong thời gian ngắn thay vì nhận lỗi cổng (xác nhận `lb_try_duration` ở `deploy/Caddyfile` còn nguyên sau T012)

---

## Phase 6: User Story 4 — Quay lui (P2)

**Goal**: quay về bản trước mà không dựng lại ảnh.

**Independent Test**: triển khai bản A, rồi B, rồi quay lại A bằng mã bản → hệ thống phục vụ lại A.

- [ ] T041 [US4] Kiểm chứng E5 (SC-004): triển khai bản thứ hai rồi quay lại bản đầu bằng `workflow_dispatch` với `image_tag`. **Đạt khi**: hoàn tất dưới 5 phút và **không dựng lại ảnh**
- [ ] T042 [US4] Kiểm chứng FR-020: sau vài lần triển khai, ảnh cũ được dọn nhưng vẫn **còn đủ để quay lui** (`KEEP_IMAGES` ở `deploy/vps-deploy.sh` dòng 17)
- [ ] T043 [US4] Bổ sung mục quay lui vào `docs/deployment-runbook.md`: nêu rõ quay lui mã nguồn **không** quay lui thay đổi cấu trúc dữ liệu, và phải đọc mục này trước khi quay lui một bản có kèm thay đổi dữ liệu

---

## Phase 7: User Story 5 — Nhìn thấy hệ thống đang làm gì (P2)

**Goal**: xem log tập trung và truy cập cơ sở dữ liệu từ máy cá nhân, không mở cổng ra Internet.

**Independent Test**: gây một lỗi có chủ đích, tìm thấy nó trong log tập trung; kết nối cơ sở dữ liệu qua đường hầm.

- [ ] T044 [US5] (CHỦ REPO) Cài tác nhân thu log trên máy và nạp `deploy/google-cloud-ops-agent.yaml`. Xác nhận cơ chế làm mới đường dẫn ở `deploy/vps-deploy.sh` dòng 126–139 chạy đúng sau T014 — nó `docker inspect` container ứng dụng theo tên, nên tiền tố mới phải khớp
- [ ] T045 [US5] Kiểm chứng E6 (SC-007): gây một lỗi có chủ đích, tìm lại nó ở nơi thu log trong vòng 2 phút, **không đăng nhập vào máy**
- [ ] T046 [US5] (CHỦ REPO) Dựng đường hầm truy cập cơ sở dữ liệu theo `deploy/ssh/70-dbtunnel.conf` và `deploy/scripts/db-access.sh`; xác nhận kết nối được từ máy cá nhân (FR-011)
- [ ] T047 [US5] Kiểm chứng E3 (SC-008): quét cổng từ ngoài → chỉ thấy cổng web và cổng quản trị từ xa. **Cổng cơ sở dữ liệu đóng**

---

## Phase 8: User Story 6 — Người tiếp theo làm được mà không cần hỏi (P3)

**Goal**: một người chưa từng dựng hệ thống này đọc tài liệu và dựng lại được từ đầu.

**Independent Test**: một người khác dựng được môi trường thứ hai chỉ bằng tài liệu trong repo, không hỏi thêm.

- [ ] T048 [US6] Rà `docs/deployment-runbook.md` sau khi T029–T047 đã chạy thật: mọi chỗ thực tế khác tài liệu đều là lỗi của tài liệu. Cập nhật theo thực tế, không theo dự định
- [ ] T049 [US6] Kiểm chứng FR-034: nhờ một người chưa làm feature này đọc runbook và nêu bước đầu tiên họ không hiểu. Bước đó là bước phải viết lại
- [ ] T050 [US6] Thêm vào `CLAUDE.md` hoặc `README.md` một trỏ dẫn tới `docs/deployment-runbook.md`, để người sau tìm thấy nó mà không cần biết trước là nó tồn tại

---

## Phase 9: Polish & Cross-Cutting

- [ ] T051 [P] Cập nhật `specs/002-gcp-vm-deploy/checklists/requirements.md`: thêm mục kết quả thực hiện, đánh dấu FR nào đã chứng minh bằng phép kiểm nào
- [ ] T052 [P] Đối chiếu lần cuối `specs/002-gcp-vm-deploy/data-model.md` với hạ tầng thật: 6 bất biến còn đúng không, đặc biệt bất biến 6 (địa chỉ người gọi là địa chỉ thật) đã chứng minh ở T033
- [ ] T053 Commit theo từng nhóm logic và mở PR từ `deploy`. **Không đẩy file test** — ràng buộc đã chốt ở feature 001

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup)
   ↓
Phase 2 (Foundational ⚠️ BLOCKING) ──── T008 (runbook) chạy song song được
   ↓
Phase 3 (US1, P1) 🎯 MVP
   ↓
Phase 4 (US2, P1) ← cần máy thật từ Phase 3 để có cái mà từ chối
   ↓
Phase 5 (US3, P2) ← CHỈ sau khi T034 đạt
   ↓
Phase 6 (US4) ─┬─ Phase 7 (US5) ─┬─ Phase 8 (US6)
               └─ song song được ─┘
   ↓
Phase 9 (Polish)
```

### Ràng buộc thứ tự không đảo được

| Trước | Sau | Vì sao |
| --- | --- | --- |
| T003 (chốt 5 định danh) | T004 | Thiếu tên tệp dấu hoặc tên secret thì T004 không viết được |
| T005 (`APP_DIR` mới) | T004 | T004 đọc tệp dấu tại `$APP_DIR`; làm ngược thì phép kiểm đi xác minh **thư mục trên máy của `a2matex-be`** |
| T004 (bước kiểm tra) | T006 và mọi lần chạy workflow | Thao tác ghi ở step đồng bộ; kiểm sau đó là kiểm sau thiệt hại |
| T009–T016 (cắt thành phần) | T029 (triển khai đầu) | `KAFKA_UI_*` là `CHANGE_ME`, mà script dừng ở dòng 30 nếu còn `CHANGE_ME` |
| T017 (FR-038) | T018 (FR-040) | Gọi bước sinh quyền trước khi nó chịu được hệ thống rỗng = lần triển khai đầu thất bại |
| T023 (IP tĩnh) | T024 (tên miền) | Tên miền phải trỏ về một địa chỉ không đổi |
| T024 (tên miền) | T029 (triển khai đầu) | Chứng chỉ xác minh qua tên miền; chưa phân giải thì không xin được |
| T030 (vai trò) | T031 (quyền) | Sinh quyền cần một vai trò quản trị tồn tại sẵn |
| T034 (phép thử từ chối) | T037 (bật tự động) | Bật tự động trước khi chứng minh = lặp lại đúng rủi ro đã khiến trigger bị gỡ |

### Parallel Opportunities

- **T002** song song với T003
- **T008** (runbook) song song với toàn bộ T004–T007, và nên bắt đầu sớm — chủ repo cần nó ở T022
- **T012** (Caddyfile) song song với T009–T011 (compose) — khác file
- **T016** (`.env.production.example`) song song với T013–T015 (`vps-deploy.sh`) — khác file
- **Phase 6, 7, 8** song song với nhau sau khi Phase 5 xong
- **T051, T052** song song

### Trong mỗi story

- Sửa file repo → cổng chất lượng → dựng hạ tầng → chạy → kiểm chứng
- Mọi task `(CHỦ REPO)` chặn task kiểm chứng đứng sau nó

---

## Implementation Strategy

### MVP = Phase 1 + 2 + 3

Dừng sau **T033**. Lúc đó hệ thống đã phục vụ thật qua HTTPS trên hạ tầng riêng, triển khai
được bằng tay, và không còn khả năng chạm vào máy của `a2matex-be`. Tự động hoá, quay lui,
quan sát đều là tiện nghi so với mốc đó.

Nhưng **T034 không nằm trong MVP mà vẫn phải làm ngay sau**: nó là phép kiểm duy nhất chứng
minh cơ chế bảo vệ hoạt động. Bỏ qua nó nghĩa là cả Phase 2 chỉ là niềm tin.

### Thứ tự giao hàng

1. Phase 1+2 → cửa sổ nguy hiểm đóng lại, tài liệu có
2. Phase 3 → **MVP**, hệ thống phục vụ thật
3. Phase 4 → chứng minh cơ chế bảo vệ
4. Phase 5 → bớt việc tay
5. Phase 6+7+8 → vận hành được lâu dài

### Giới hạn đã biết

`gcloud` **chưa cài** trên máy phát triển và không có phiên đăng nhập. 10 task mang nhãn
`(CHỦ REPO)` — T022 → T028, T030, T044, T046 — không tự động hoá được từ đây. Phần làm được
trong repo là T001 → T021, T037, T043, T048 → T053.

---

## Notes

- `[P]` = khác file, không phụ thuộc task chưa xong
- Commit sau mỗi nhóm logic; **không đẩy file test**
- Mỗi checkpoint là một điểm dừng hợp lệ
- Task kiểm chứng (T032 → T035, T038 → T042, T045, T047, T049) **không bỏ được**: feature này
  không có test tự động, nên chúng là bằng chứng duy nhất
