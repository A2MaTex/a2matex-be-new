---

description: "Task list for 001-auth-invite-only"
---

# Tasks: Xác thực theo lời mời (Invite-only Authentication)

**Input**: Design documents from `/specs/001-auth-invite-only/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/README.md)

**Tests**: Có — nhưng **chỉ ở nơi spec yêu cầu đích danh**. `quickstart.md` nêu rõ: những gì
chỉ sai khi có cơ sở dữ liệu thật (ràng buộc duy nhất không phân biệt hoa thường, hai đăng
nhập social song song, ghi đè mã OTP giữa hai Organization) **phải** kiểm ở tầng đầu-cuối vì
bản giả lập không bao giờ tái hiện được. Không sinh một task kiểm thử cho mỗi tệp.

**Organization**: Nhóm theo user story để mỗi story triển khai và kiểm thử độc lập được.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: chạy song song được (khác tệp, không phụ thuộc task chưa xong)
- **[Story]**: user story mà task phục vụ (US1…US6)
- Mọi task đều ghi đường dẫn tệp cụ thể

## Thứ tự phase khác thứ tự user story — có lý do

Spec đánh US1 (admin cấp quyền) và US2 (đăng nhập mật khẩu) **cùng P1**, nên thứ tự giữa
chúng là lựa chọn kỹ thuật. Chọn **US2 trước US1**:

- US2 kiểm thử độc lập được **ngay sau Phase 1**, dùng tài khoản admin do seed tạo. Không cần
  gì từ US1.
- US1 thì ngược lại: muốn kiểm "admin tạo tài khoản" phải đăng nhập được bằng admin trước —
  tức là cần endpoint đăng nhập của US2.

Đây cũng đúng thứ tự ở `plan.md` (bước 3 trước bước 5). Spec cũng tự nói hai story này hợp lại
mới thành "lát cắt nhỏ nhất dùng được", nên **MVP = US2 + US1**, không phải một story đơn lẻ.

## Một quy tắc chi phối toàn bộ danh sách

Script seed quyền quét các route **đang khai báo trong mã nguồn**. Chạy nó trước khi route tồn
tại thì route đó không có bản ghi quyền và guard trả `403` cho **tất cả mọi người, kể cả
admin** (Nguyên tắc II — lỗi này đã xảy ra thật và constitution có dẫn chứng).

Vì vậy mỗi phase thêm route đều **kết thúc bằng** một task chạy lại seed quyền và xoá cache.
Đó là cái giá để từng story kiểm thử độc lập được, thay vì dồn một lần ở cuối.

---

## Phase 1: Setup — Schema, migration, entity, cấu hình, seed

**Purpose**: Dựng nền dữ liệu. Mọi thứ khác phụ thuộc phase này (plan.md bước 1).

**⚠️ Toàn bộ thay đổi schema nằm trong MỘT migration** (Nguyên tắc III).

- [X] T001 Thêm model `Organization` vào `prisma/schema.prisma`: `id` UUID khoá chính, `name` VarChar(255), `slug` VarChar(100) **duy nhất**, `status` enum `ACTIVE`/`INACTIVE` mặc định `ACTIVE`, cùng `createdAt`/`updatedAt`/`deletedAt` theo quy ước các bảng sẵn có
- [X] T002 Thêm `organizationId` (UUID, **NOT NULL**, khoá ngoại tới `Organization`) vào model `User` trong `prisma/schema.prisma`
- [X] T003 Thêm `organizationId` (UUID, **NOT NULL**, khoá ngoại) và `failedAttempts` (Int, mặc định `0`) vào model `VerificationCode`, và đổi `@@unique([email, type])` thành `@@unique([organizationId, email, type])` giữ nguyên mệnh đề `where: deletedAt IS NULL`, trong `prisma/schema.prisma`
- [X] T004 Thêm `organizationId` (UUID, **NOT NULL**, khoá ngoại) vào model `UserIdentity` và đổi `@@unique([provider, providerUserId])` thành `@@unique([organizationId, provider, providerUserId])`; **giữ nguyên** `@@unique([userId, provider])` trong `prisma/schema.prisma`
- [X] T005 Sinh khung migration bằng `npm run prisma:migrate:create` (cờ `--create-only`) — tạo `prisma/migrations/<timestamp>_auth_invite_only/migration.sql`
- [X] T006 Viết tay vào `prisma/migrations/<timestamp>_auth_invite_only/migration.sql` hai index trên biểu thức mà Prisma không khai báo được: `CREATE UNIQUE INDEX "User_organizationId_email_idx" ON "User" ("organizationId", lower(email)) WHERE "deletedAt" IS NULL;` và `CREATE UNIQUE INDEX "User_organizationId_username_idx" ON "User" ("organizationId", lower(username)) WHERE "deletedAt" IS NULL;` — **cả hai đều dùng `lower()`** vì FR-004 yêu cầu email và username đều không phân biệt hoa thường
- [X] T007 Thêm vào `prisma/migrations/<timestamp>_auth_invite_only/migration.sql` câu lệnh cập nhật dữ liệu đổi tên vai trò `CUSTOMER` → `TESTER` — là **dữ liệu**, không phải enum; sửa hằng số trong mã mà không cập nhật dòng này sẽ làm tra cứu vai trò mặc định thất bại ngay khi khởi động (research R10)
- [X] T008 Thêm chú thích `///` vào model `User` trong `prisma/schema.prisma` ghi rõ bảng có index trên biểu thức cần xử lý thủ công khi migrate, theo đúng cách `a2matex-be` đã làm
- [X] T009 Xác minh migration áp dụng sạch trên database rỗng: xoá volume, chạy `npm run prisma:migrate:deploy`, kiểm đủ 2 index biểu thức và 3 khoá duy nhất mới bằng `\d "User"` / `\d "VerificationCode"` / `\d "UserIdentity"`
- [X] T010 [P] Tạo `src/entities/organization.model.ts` — schema Zod cho `Organization`, kế thừa `Base` như các entity sẵn có
- [X] T011 [P] Tạo `src/entities/user-identity.model.ts` — entity còn thiếu ở repo nền (bảng đã có trong schema nhưng tệp thì chưa), gồm `provider`, `providerUserId`, `userId`, `organizationId`, `email` nullable
- [X] T012 [P] Thêm `organizationId: z.uuid()` vào `src/entities/user.model.ts`
- [X] T013 [P] Thêm `organizationId: z.uuid()` và `failedAttempts: z.number().int()` vào `src/entities/verification.model.ts`
- [X] T014 [P] Đổi `RoleName.Customer: 'CUSTOMER'` thành `RoleName.Tester: 'TESTER'` trong `src/shared/constants/role.constant.ts`
- [X] T015 Thêm vào `src/shared/config.ts`: biến client id/secret của Google và GitHub, danh sách địa chỉ chuyển hướng cho phép, thời hạn chờ gọi nhà cung cấp, ngưỡng và cửa sổ chống dò, tên/slug Organization khởi đầu — kèm `superRefine` bắt lỗi cấu hình mâu thuẫn (khai client id mà thiếu secret; bật social login mà danh sách chuyển hướng rỗng) để app **từ chối khởi động** theo FR-042
- [X] T016 [P] Bổ sung các biến mới vào `.env.example` kèm chú thích tiếng Việt theo đúng văn phong tệp hiện có
- [X] T017 Sửa `src/seed/create-role.ts` theo trình tự bắt buộc ở `data-model.md`: tạo Organization khởi đầu (tên/slug từ biến môi trường, có mặc định) **trước**, rồi tạo hai vai trò `ADMIN` và `TESTER`, rồi tạo admin đầu tiên gắn vào Organization đó — thiếu bước đầu thì seed hỏng ngay lần chạy đầu trên database rỗng

**Checkpoint**: `npm run prisma:migrate:deploy && npm run seed:roles` chạy sạch trên database rỗng; tồn tại đúng một Organization, hai vai trò, một admin.

---

## Phase 2: Foundational — Tầng dùng chung

**Purpose**: Bổ sung năng lực mà mọi story đều cần (plan.md bước 2).

**⚠️ CRITICAL**: Không story nào bắt đầu được trước khi phase này xong.

- [X] T018 Thêm `IncrementWithExpiry(prefixKey: string, key: string, ttl: CacheExpiration): Promise<number>` vào interface `CacheProvider` trong `src/shared/infrastructure/cache/cache.interface.ts` — đi theo tiền lệ `AcquireLock`/`ReleaseLock` (bọc thao tác Redis nguyên tử thành method có kiểu), **không** dùng `GetClient()` vốn trả `unknown` và chưa từng được dùng ở đâu trong repo (research R2)
- [X] T019 Cài đặt `IncrementWithExpiry` trong `src/shared/infrastructure/cache/redis/redis-cache.provider.ts` bằng `INCR` rồi `EXPIRE`, **chỉ đặt TTL khi giá trị trả về bằng 1** để cửa sổ không bị gia hạn vô hạn
- [X] T020 [P] Đổi `getCustomerRoleId()` thành `getTesterRoleId()` và trường cache tương ứng trong `src/shared/repositories/shared-role.repo.ts`
- [X] T021 [P] Trong `src/shared/repositories/shared-user.repo.ts`: đổi tên `hasActiveCustomer` theo vai trò mới, và **chốt một cách hiểu duy nhất** cho quan hệ tài khoản–vai trò — `findUniqueIncludeRolePermissions` hiện lấy `take: 1` rồi bỏ phần còn lại, trong khi guard lại gộp mọi vai trò; theo FR-050 mỗi tài khoản có đúng một vai trò hệ thống, và dữ liệu lệch phải xử lý theo hướng an toàn nhất (lấy phần giao, không chọn bừa dòng đầu tiên)
- [X] T022 Mở rộng truy vấn tài khoản trong `src/shared/guards/access-token.guard.ts` để `select` thêm `organizationId` và gắn vào request — **không tốn thêm truy vấn nào** vì guard vốn đã truy vấn bảng này mỗi request; **không** thêm claim vào JWT (research R4, FR-047)
- [X] T023 [P] Tạo `src/shared/decorators/active-organization.decorator.ts` — param decorator đọc `organizationId` mà T022 gắn lên request
- [X] T024 Thêm thao tác vô hiệu hoá **toàn bộ** refresh token của một tài khoản vào `src/shared/repositories/shared-user.repo.ts` — năng lực mới, không port được: `deleteRefreshToken` ở repo nguồn chỉ nhận `{id}` hoặc `{token}`, tức xoá một dòng (research R5)
- [X] T025 Thêm `IsActiveOrganizationResolved`-style kiểm tra vào `src/shared/guards/access-token.guard.ts`: nếu tồn tại **nhiều hơn một** Organization `ACTIVE`, luồng phải **thất bại rõ ràng**, không tự chọn dòng đầu tiên (FR-046a)

**Checkpoint**: Tầng dùng chung biên dịch sạch, `npm run lint` và `npm test` xanh.

---

## Phase 3: User Story 2 — Đăng nhập bằng mật khẩu (P1) 🎯 nửa đầu MVP

**Goal**: Người đã có tài khoản vào được hệ thống bằng email và mật khẩu; lần đăng nhập đầu tiên kích hoạt tài khoản.

**Independent Test**: Dùng **tài khoản admin do seed tạo** ở Phase 1 — không cần gì từ story khác. Đăng nhập bằng email + mật khẩu → nhận cặp token → gọi được một API cần xác thực.

### Tests for User Story 2

- [X] T026 [P] [US2] Viết `test/auth-login.e2e-spec.ts` kiểm **hai phản hồi phải giống hệt nhau** (mã trạng thái, thân phản hồi) giữa email không tồn tại và email tồn tại nhưng sai mật khẩu — FR-008, SC-008. Đây là thứ chỉ kiểm được ở tầng đầu-cuối vì nó so sánh phản hồi HTTP thật
- [X] T027 [P] [US2] Viết `test/auth-login-case-insensitive.e2e-spec.ts` kiểm đăng nhập bằng email khác hoa thường vẫn vào đúng tài khoản, và email chứa `_` không khớp nhầm sang tài khoản khác — cần cơ sở dữ liệu thật vì đây là hành vi của index và của truy vấn SQL

### Implementation for User Story 2

- [X] T028 [P] [US2] Tạo `src/routes/auth/auth.model.ts` — schema Zod cho đăng nhập (`email`, `password`), làm mới phiên, đăng xuất, đổi mật khẩu; **mật khẩu tối thiểu 8 ký tự, không luật về kiểu ký tự** (FR-052); **bỏ hẳn** trường `account` nhận cả username của repo nguồn (FR-006)
- [X] T029 [P] [US2] Tạo `src/routes/auth/auth.dto.ts` bọc các schema ở T028 bằng `createZodDto`
- [X] T030 [P] [US2] Tạo `src/routes/auth/auth.error.ts` — **không định nghĩa lại** `AccountBlockedException` và `UnauthorizedAccessException`, hai ngoại lệ này đã có trong `src/shared/errors/auth.error.ts`
- [X] T031 [US2] Tạo `src/routes/auth/auth.repo.ts` với hàm tra cứu tài khoản theo email dùng **SQL thô** `lower(email) = lower($1) AND "organizationId" = $2 AND "deletedAt" IS NULL` — **không** dùng `mode: 'insensitive'` của Prisma vì nó dịch thành `ILIKE`, coi `%` và `_` trong tham số là ký tự đại diện và sẽ khớp nhầm `a_b@cty.com` sang tài khoản khác (research R8)
- [X] T032 [US2] Cài đặt đăng nhập trong `src/routes/auth/auth.service.ts` với thứ tự kiểm **đảo so với repo nguồn**: so khớp mật khẩu **trước**, rồi mới xét trạng thái tài khoản — repo nguồn ném lỗi "bị khoá" trước khi so mật khẩu, làm lộ email nào tồn tại (research R6, FR-008a). Luôn chạy phép băm kể cả khi tài khoản không tồn tại, để thời gian phản hồi không thành kênh rò
- [X] T033 [US2] Thêm vào `src/routes/auth/auth.service.ts` bước chuyển trạng thái `INACTIVE` → `ACTIVE` ở lần đăng nhập thành công đầu tiên (FR-009)
- [X] T034 [US2] Cài đặt làm mới phiên và đăng xuất trong `src/routes/auth/auth.service.ts`: đăng xuất là **đăng xuất khỏi mọi nơi** (FR-023); làm mới **phải thất bại khi phiên đã chết** — repo nguồn vẫn cấp token mới cho phiên đã bị vô hiệu hoá, khiến người gọi nhận phản hồi thành công kèm cặp token vô dụng (FR-051, research R5)
- [X] T035 [US2] Thay phép cộng mốc hết hạn bằng `new Date(Date.now() + ms(<chuỗi cấu hình>))` trong `src/routes/auth/auth.service.ts` — thư viện ngày tháng mà service nguồn dùng **không có** trong `package.json` của repo này, và `ms` thì đã có sẵn (research R7)
- [X] T036 [US2] Tạo `src/routes/auth/auth.controller.ts` với `POST /auth/login`, `POST /auth/refresh-token`, `POST /auth/logout` — đánh dấu công khai cho hai route đầu, đặt cookie theo tiện ích `auth-cookie` sẵn có
- [X] T037 [US2] Tạo `src/routes/auth/auth.module.ts` và khai báo vào mảng `imports` của `src/app.module.ts`
- [X] T038 [US2] Cài đặt làm chậm dần khi sai mật khẩu trong `src/routes/auth/auth-throttle.guard.ts`, tính theo **cả email lẫn IP**, dùng `IncrementWithExpiry` từ T018 — **làm chậm, không khoá tài khoản**: người lạ gõ sai hàng loạt không được làm chủ tài khoản mất khả năng đăng nhập (FR-057, FR-057a); người gõ sai 1–2 lần không được cảm nhận thấy độ trễ (SC-018)
- [X] T039 [US2] Chạy `npm run seed:permissions` rồi **xoá cache quyền-theo-vai-trò**, và cấp quyền các route mới cho hai vai trò (FR-040)

**Checkpoint**: Đăng nhập bằng tài khoản seed hoạt động; T026 và T027 xanh. **Chưa cấp được quyền cho người mới** — đó là US1.

---

## Phase 4: User Story 1 — Admin cấp quyền truy cập (P1) 🎯 nửa sau MVP

**Goal**: Admin tạo tài khoản cho một email; người đó xuất hiện trong danh sách quản trị với trạng thái chưa-đăng-nhập và vai trò `TESTER`.

**Independent Test**: Đăng nhập bằng admin (cần US2), tạo tài khoản mới, thấy nó trong danh sách. Tạo lại cùng email → `422` chỉ đúng trường `email`.

### Tests for User Story 1

- [X] T040 [P] [US1] Viết `test/admin-user-create-concurrent.e2e-spec.ts` bắn **hai yêu cầu tạo tài khoản cùng email đồng thời** → đúng một thành công. Đây là bài kiểm chứng rằng index duy nhất ở T006 thực sự tồn tại; kiểm ở tầng ứng dụng sẽ luôn xanh kể cả khi index bị bỏ sót

### Implementation for User Story 1

- [X] T041 [P] [US1] Tạo `src/routes/user/user.model.ts` — schema Zod cho tạo tài khoản (`email`, `username`, `fullName`, `password` tạm với ràng buộc tối thiểu 8 ký tự theo FR-052) và cho truy vấn danh sách có phân trang
- [X] T042 [P] [US1] Tạo `src/routes/user/user.dto.ts` và `src/routes/user/user.error.ts` — lỗi trùng phải nêu đúng trường gây xung đột qua `path` (FR-004)
- [X] T043 [US1] Tạo `src/routes/user/user.repo.ts` — tạo tài khoản kèm hồ sơ và gán vai trò `TESTER` trong **một giao dịch**; mọi truy vấn đều thêm điều kiện `organizationId` (FR-047)
- [X] T044 [US1] Cài đặt nghiệp vụ tạo tài khoản trong `src/routes/user/user.service.ts`: kiểm trùng email **và** username **không phân biệt hoa thường** trước khi ghi, và bắt lỗi vi phạm ràng buộc duy nhất từ cơ sở dữ liệu để quy về cùng thông báo thay vì để lộ lỗi thô (FR-004)
- [X] T045 [US1] Bảo đảm luồng tạo tài khoản **không gửi email nào** (FR-005) — không gọi dịch vụ email trong `src/routes/user/user.service.ts`
- [X] T046 [US1] Cài đặt danh sách tài khoản có phân trang trong `src/routes/user/user.service.ts`, mỗi dòng trả email, username, họ tên, vai trò, trạng thái, thời điểm tạo (Story 1 kb.1); lọc và tìm kiếm thuộc US6
- [X] T047 [US1] Tạo `src/routes/user/user.controller.ts` với `POST /admin/users` và `GET /admin/users`, tiền tố route `admin/users` — lưu ý **tên module quyền lấy từ đường dẫn**, nên nhóm này seed vào module `ADMIN` bất kể tên thư mục
- [X] T048 [US1] Tạo `src/routes/user/user.module.ts` và khai báo vào `src/app.module.ts`
- [X] T049 [US1] Chạy lại `npm run seed:permissions` + xoá cache, cấp quyền hai route mới **chỉ** cho vai trò `ADMIN` (FR-039)

**Checkpoint**: 🎯 **MVP hoàn chỉnh** — admin cấp quyền, người được cấp đăng nhập bằng mật khẩu. Dừng lại và kiểm chứng trước khi đi tiếp.

---

## Phase 5: User Story 4 — Admin thu hồi quyền (P1)

**Goal**: Admin khoá một tài khoản; người đó mất quyền ngay ở mọi cửa và mọi phiên đang mở đều chết.

**Independent Test**: Người dùng đang có phiên hợp lệ → admin thu hồi → request kế tiếp của họ bị từ chối mà không cần chờ token hết hạn.

### Tests for User Story 4

- [X] T050 [P] [US4] Viết `test/admin-user-revoke.e2e-spec.ts` kiểm: sau khi thu hồi, request cần xác thực bị từ chối **và** refresh token cũ không đổi được lấy token mới (SC-003, FR-051)
- [X] T051 [P] [US4] Viết `test/auth-banned-disclosure.e2e-spec.ts` kiểm rò rỉ: gõ email của người bị khoá kèm mật khẩu **sai** → phản hồi giống hệt email không tồn tại; kèm mật khẩu **đúng** → mới báo "tài khoản bị khoá" (FR-008a)

### Implementation for User Story 4

- [X] T052 [US4] Cài đặt đổi trạng thái tài khoản trong `src/routes/user/user.service.ts`: thu hồi phải **đồng thời** vô hiệu hoá toàn bộ refresh token (dùng T024), đánh dấu phiên không hoạt động, và tiêu huỷ mọi mã OTP đang chờ — tất cả trong một giao dịch (FR-031, FR-055)
- [X] T053 [US4] Thêm kiểm tra bảo vệ vào `src/routes/user/user.service.ts`: từ chối khi admin tự thu hồi mình, và khi thao tác làm Organization không còn admin nào **đang hoạt động** — định nghĩa đã chốt ở FR-035: mang vai trò `ADMIN`, chưa xoá, **không bị khoá**, vai trò đang hoạt động; trạng thái *chưa-đăng-nhập* **vẫn tính là đang hoạt động**
- [X] T054 [US4] Cài đặt khôi phục quyền trong `src/routes/user/user.service.ts` — trả về trạng thái `ACTIVE`, và **không xoá** liên kết Google/GitHub khi thu hồi để khôi phục xong vẫn đăng nhập social được (FR-033, FR-034)
- [X] T055 [US4] Thêm `PUT /admin/users/:userId/status` vào `src/routes/user/user.controller.ts`
- [X] T056 [US4] Chạy lại `npm run seed:permissions` + xoá cache, cấp quyền route mới cho `ADMIN`

**Checkpoint**: Vòng đời cấp quyền → dùng → thu hồi đã khép kín. T050, T051 xanh.

---

## Phase 6: User Story 3 — Đăng nhập bằng Google / GitHub (P1)

**Goal**: Người có email đã được cấp quyền vào được bằng Google hoặc GitHub; **không cửa nào tạo tài khoản mới**.

**Independent Test**: Tạo tài khoản cho `an@cty.com` qua US1 → đăng nhập bằng Google của chính email đó → vào được. Đăng nhập bằng Google của email **chưa** được cấp → bị từ chối **và số tài khoản trong hệ thống không đổi**.

### Tests for User Story 3

- [X] T057 [P] [US3] Viết `test/auth-social-no-autocreate.e2e-spec.ts` — **bài kiểm chứng quan trọng nhất của cả feature**: đăng nhập social bằng email chưa được cấp quyền → bị từ chối, và **đếm số tài khoản trước/sau phải bằng nhau** (FR-001, FR-014, SC-001, SC-002)
- [X] T058 [P] [US3] Viết `test/auth-social-concurrent-link.e2e-spec.ts` bắn hai yêu cầu đăng nhập social song song cho cùng một người chưa có liên kết → chỉ một liên kết được tạo, **cả hai** phải kết thúc bằng phiên hợp lệ chứ không phải lỗi hệ thống (mục Edge Cases)

### Implementation for User Story 3

- [X] T059 [P] [US3] Mang `src/routes/auth/oauth/oauth.type.ts` từ `a2matex-be` sang — kiểu danh tính đã chuẩn hoá, giữ gần như nguyên trạng
- [X] T060 [P] [US3] Mang `src/routes/auth/oauth/google-oauth.client.ts` sang, giữ nguyên thời hạn chờ và xử lý lỗi; chuyển mọi lỗi và dữ liệu sai định dạng thành phản hồi "dịch vụ tạm thời không khả dụng" (FR-017)
- [X] T061 [P] [US3] Mang `src/routes/auth/oauth/github-oauth.client.ts` sang với cùng yêu cầu như T060
- [X] T062 [US3] **KHÔNG** mang `oauth/username-generator.ts` sang. Xoá luôn nhánh tạo tài khoản, vòng thử lại `MAX_USERNAME_ATTEMPTS` và hàm nhận diện xung đột username khỏi `src/routes/auth/auth.service.ts` — khoảng 150 dòng phức tạp nhất của service nguồn, không còn lý do tồn tại khi không cửa nào được tạo tài khoản
- [X] T063 [US3] Cài đặt nhận diện người quay lại trong `src/routes/auth/auth.service.ts` **qua liên kết nhà cung cấp, không qua email** — đổi email ở phía nhà cung cấp hoặc mất quyền đọc email đều không được làm người dùng mất quyền truy cập (FR-012)
- [X] T064 [US3] Cài đặt nhánh chưa-có-liên-kết trong `src/routes/auth/auth.service.ts`: bắt buộc nhà cung cấp trả email **đã xác minh**, tra tài khoản theo email trong Organization, **gắn liên kết vào tài khoản sẵn có**; nếu không tìm thấy thì **từ chối** — tuyệt đối không tạo tài khoản, không tạo liên kết (FR-013, FR-014, FR-015)
- [X] T065 [US3] Trong `src/routes/auth/auth.service.ts`, bảo đảm việc gắn liên kết **chỉ ghi thêm dòng liên kết**, không ghi đè họ tên, email hay bất kỳ thông tin hồ sơ nào người dùng đang có — đăng nhập bằng Google không phải là sự đồng ý cho ghi đè hồ sơ (FR-015)
- [X] T066 [US3] Cài đặt thứ tự từ chối cố định ở cửa social trong `src/routes/auth/auth.service.ts` theo FR-060: **bị khoá** → **không có vai trò hoạt động** → **chưa được cấp quyền**; khi rơi vào nhiều trường hợp thì kết cục đầu tiên thắng
- [X] T067 [US3] Kiểm tra địa chỉ chuyển hướng trong `src/routes/auth/auth.service.ts` bằng **so khớp chính xác** với danh sách cho phép, không so khớp theo tiền tố (tiền tố sẽ chấp nhận mọi đường dẫn dưới cùng một origin), và chặn **trước khi** liên hệ nhà cung cấp (FR-011)
- [X] T068 [US3] Thêm `POST /auth/google` và `POST /auth/github` vào `src/routes/auth/auth.controller.ts`, đánh dấu công khai
- [X] T069 [US3] Chạy lại `npm run seed:permissions` + xoá cache

**Checkpoint**: Cả ba cửa đăng nhập hoạt động. T057 và T058 xanh — mô hình invite-only được chứng minh, không chỉ được mô tả.

---

## Phase 7: User Story 5 — Quản lý mật khẩu và chống dò (P2)

**Goal**: Người dùng đổi được mật khẩu tạm, tự đặt lại khi quên, và luồng OTP không dò cạn được.

**Independent Test**: Đăng nhập bằng mật khẩu tạm → đổi sang mật khẩu mới → đăng xuất → vào lại bằng mật khẩu mới thành công, mật khẩu cũ thất bại.

### Tests for User Story 5

- [X] T070 [P] [US5] Viết `test/auth-otp-bruteforce.e2e-spec.ts` kiểm: nhập sai OTP quá ngưỡng → mã bị tiêu huỷ, mã **đúng** gửi sau đó cũng không còn tác dụng (FR-056, SC-016)
- [X] T071 [P] [US5] Viết `test/auth-password-reset-sessions.e2e-spec.ts` kiểm quy tắc ba luồng ở FR-053: đặt lại qua OTP và admin đặt lại hộ → **giết** phiên; tự đổi mật khẩu → **giữ** phiên (SC-017)

### Implementation for User Story 5

- [X] T072 [US5] Cài đặt tự đổi mật khẩu trong `src/routes/auth/auth.service.ts` — yêu cầu mật khẩu hiện tại đúng, **giữ nguyên phiên hiện tại**, và thêm `PUT /auth/password` vào `src/routes/auth/auth.controller.ts` (FR-025, FR-053)
- [X] T073 [US5] Cài đặt xin mã OTP trong `src/routes/auth/auth.service.ts` — **luôn** trả cùng một phản hồi bất kể email có tồn tại, đã bị khoá, hay chưa được cấp quyền; repo nguồn báo thẳng "không tìm thấy email", trái FR-027 và FR-054
- [X] T074 [US5] Cài đặt đếm số lần nhập sai OTP trong `src/routes/auth/auth.repo.ts` và `src/routes/auth/auth.service.ts`, dùng cột `failedAttempts` ở T003 — **trong cơ sở dữ liệu**, không dùng Redis — bộ đếm phải sống và chết cùng mã, và việc tiêu huỷ mã khi vượt ngưỡng phải nguyên tử với việc đếm; Redis bị xoá hoặc khởi động lại sẽ đưa bộ đếm về 0 trong khi mã vẫn còn hạn (research R3)
- [X] T075 [US5] Cài đặt giới hạn tần suất **gửi** OTP theo email và IP dùng `IncrementWithExpiry` trong `src/routes/auth/auth-throttle.guard.ts`, để luồng quên mật khẩu không thành công cụ gửi thư rác (FR-058)
- [X] T076 [US5] Trong `src/routes/auth/auth-throttle.guard.ts` và `src/routes/auth/auth.error.ts`, bảo đảm phản hồi khi bị chặn bởi giới hạn chống dò **không tiết lộ thêm gì** về sự tồn tại của tài khoản — giữ đúng nguyên tắc ở FR-008 và FR-027 (FR-059)
- [X] T077 [US5] Cài đặt đặt lại mật khẩu bằng OTP trong `src/routes/auth/auth.service.ts` — tiêu huỷ mã sau khi dùng, **vô hiệu hoá phiên** đang mở, và thêm `POST /auth/otp` + `POST /auth/forgot-password` vào controller (FR-026, FR-053)
- [X] T078 [US5] Cài đặt admin đặt lại mật khẩu hộ: thêm `PUT /admin/users/:userId/password` vào `src/routes/user/user.controller.ts`, **vô hiệu hoá phiên** của tài khoản đó; quy tắc áp theo **luồng được dùng**, nên admin dùng chức năng này lên chính mình cũng mất phiên (FR-028, FR-053)
- [X] T079 [US5] Tiêu huỷ mọi mã OTP đang chờ khi mật khẩu được đặt lại bằng bất kỳ luồng nào, trong `src/routes/auth/auth.service.ts` và `src/routes/user/user.service.ts` (FR-055)
- [X] T080 [US5] Chạy lại `npm run seed:permissions` + xoá cache

**Checkpoint**: Mật khẩu tạm không còn là rủi ro dài hạn; luồng OTP không dò cạn được.

---

## Phase 8: User Story 6 — Admin xem và phân quyền (P2)

**Goal**: Admin tìm được người cần tìm, xem chi tiết, và đổi vai trò hệ thống.

**Independent Test**: Tạo vài tài khoản → lọc theo trạng thái và tìm theo email/username/họ tên → trả đúng tập mong đợi. Đổi một `TESTER` thành `ADMIN` → quyền mới có hiệu lực ở request kế tiếp của họ.

### Tests for User Story 6

- [X] T081 [P] [US6] Viết `test/admin-user-forbidden.e2e-spec.ts` đăng nhập bằng `TESTER` rồi gọi **lần lượt mọi** endpoint quản trị → tất cả phải `403` (FR-039)

### Implementation for User Story 6

- [X] T082 [US6] Mở rộng truy vấn danh sách trong `src/routes/user/user.repo.ts`: lọc theo trạng thái và tìm kiếm theo email / username / họ tên, giữ phân trang (FR-036)
- [X] T083 [US6] Cài đặt xem chi tiết tài khoản trong `src/routes/user/user.service.ts`, trả kèm vai trò và **danh sách nhà cung cấp đã liên kết**; thêm `GET /admin/users/:userId` vào controller (FR-037)
- [X] T084 [US6] Cài đặt đổi vai trò hệ thống trong `src/routes/user/user.service.ts` — là thao tác **thay thế, không phải thêm vào** (FR-050); từ chối nếu hạ vai trò làm Organization hết admin hoạt động (FR-035); thêm `PUT /admin/users/:userId/role` vào controller
- [X] T085 [US6] Viết `test/admin-user-role-change.e2e-spec.ts` xác minh vai trò mới có hiệu lực ở **request kế tiếp** mà không bắt đăng nhập lại; đối chiếu với `src/shared/guards/access-token.guard.ts` — guard đọc lại vai trò mỗi request và cache đánh khoá theo vai trò chứ không theo người dùng, nên **không** cần xoá cache ở đây (FR-038)
- [X] T086 [US6] Chạy lại `npm run seed:permissions` + xoá cache — **lần cuối**, lúc này đủ 14 endpoint

**Checkpoint**: Toàn bộ 6 user story hoạt động độc lập.

---

## Phase 9: Polish & Cross-Cutting

- [X] T087 [P] Viết `test/organization-scoping.e2e-spec.ts` kiểm SC-009: thêm Organization thứ hai, tạo tài khoản **trùng email** với người ở Organization thứ nhất → thành công và hai tài khoản độc lập; **kiểm cả phần OTP** — xin mã cho người bên này không được ghi đè mã của người bên kia (research R9)
- [X] T088 [P] Viết `test/organization-ambiguous.e2e-spec.ts` kiểm FR-046a: khi tồn tại hai Organization `ACTIVE`, luồng đăng nhập **thất bại rõ ràng** chứ không tự chọn
- [X] T089 [P] Kiểm hiệu năng danh sách tài khoản ở quy mô **1.000 tài khoản** trong một Organization, với mọi tổ hợp lọc và tìm kiếm, phải dưới **2 giây** (SC-013) — ghi kết quả vào `specs/001-auth-invite-only/quickstart.md`
- [X] T090 Cập nhật `README.md` phần "Thêm một feature module" với ví dụ thật từ feature này, và bổ sung bước tạo Organization vào trình tự phát triển cục bộ
- [X] T091 Rà toàn bộ `src/` tìm tham chiếu còn sót tới `CUSTOMER` bằng `grep -rn 'CUSTOMER\|Customer' src/` — phải không còn kết quả nào ngoài lịch sử migration
- [X] T092 Chạy đủ ba cổng chất lượng theo Nguyên tắc IV: `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build` — không dùng cờ bỏ qua hook nào
- [X] T093 Chạy toàn bộ kịch bản kiểm chứng trong `specs/001-auth-invite-only/quickstart.md` trên database sạch, gồm cả phép thử **app phải từ chối khởi động** khi thiếu client secret của Google (FR-042)

---

## ⚠️ Bộ kiểm thử e2e đã bị gỡ khỏi repo (2026-12-03)

Mục trạng thái bên dưới ghi **37/37 bài e2e xanh**. Điều đó **đã đúng tại thời điểm viết**,
nhưng chủ repo quyết định không đưa tệp test lên, nên 7 tệp e2e cộng thư mục tiện ích đã bị
**xoá hẳn**, và `vitest.config.e2e.ts` được hoàn nguyên về bản gốc. Repo hiện chỉ còn
`test/app.e2e-spec.ts` (bài kiểm tra sức khoẻ có sẵn từ commit nền).

Giữ lại mục bên dưới nguyên văn vì nó là **bản ghi điều đã xảy ra**: bộ kiểm thử đó đã chạy
thật trên PostgreSQL và Redis, và chính nó phát hiện 6 lỗi mà type-check, lint và build đều
để lọt (xem mục "Sáu lỗi chỉ lộ ra khi chạy thật").

**Cái giá phải trả, nói thẳng**: ba hành vi dưới đây giờ không còn gì bảo vệ, và chúng là
loại không kiểm được bằng unit test vì bản giả lập luôn xanh kể cả khi lỗi tồn tại —

- hai yêu cầu tạo tài khoản song song (chứng minh unique index trên biểu thức thật sự tồn tại)
- hai lần đăng nhập social song song (bên thua cuộc đua vẫn phải có phiên hợp lệ)
- ghi đè mã OTP giữa hai Organization

Cộng với bài hồi quy cho lỗi OTP khác hoa thường — lỗi đã được chứng minh là đỏ khi gỡ bản
vá. Lần sau ai sửa vào những chỗ đó sẽ không có gì báo động.

---

## Trạng thái thực thi (cập nhật 2026-12-02)

**93/93 task xong. Đã chạy thật trên PostgreSQL + Redis.**

| Cổng | Kết quả |
| --- | --- |
| `npm run lint` | 0 lỗi |
| `npx tsc --noEmit` | sạch toàn repo |
| `npm run build` | xanh |
| `npm test` (unit) | 1/1 |
| `npm run test:e2e` | **29/29** |
| Migration trên database rỗng | áp dụng sạch, đủ 6 index gồm 2 index trên biểu thức |
| SC-013 hiệu năng | **20–40ms** ở 1.020 tài khoản (ngưỡng 2s) |
| FR-042 từ chối khởi động | đúng, cả hai trường hợp cấu hình sai |

### Sáu lỗi chỉ lộ ra khi chạy thật

Không lỗi nào trong số này bị type-check, lint hay build bắt được. Ghi lại vì chúng là lý
do bộ e2e phải chạy trên database thật.

1. **TESTER không có quyền nào** — `seed:permissions` chỉ gán cho ADMIN, nên người dùng
   thường đăng nhập được nhưng **không đăng xuất và không đổi mật khẩu được** (guard trả
   403). Đã thêm `SELF_SERVICE_ROUTES` vào `src/seed/create-permissions.ts` gán đúng hai
   route `POST /auth/logout` và `PUT /auth/password` cho TESTER.

2. **Thiếu header `User-Agent` làm sập mọi cửa đăng nhập** — `Device.userAgent` là cột bắt
   buộc, decorator trả `undefined` khi client không gửi header, Prisma từ chối → 500.
   Trình duyệt luôn gửi nên a2matex-be không lộ ra, nhưng curl và thư viện HTTP thì không.
   Đã sửa `src/shared/decorators/user-agent.decorator.ts` trả `'unknown'`.

3. **`email.service` là `.tsx` chứ không phải `.ts`** — `tsc` phân giải được, vitest thì
   không. Đã đổi sang `.js` theo đúng cách phần còn lại của repo import.

4. **Test app không có global prefix** — `setGlobalPrefix` nằm trong `main.ts`, không phải
   `AppModule`, nên mọi route trả 404 trong e2e. Đã đặt trong `test/helpers/auth-e2e.helper.ts`.

5. **Ngưỡng chống dò OTP theo IP đặt bằng ngưỡng theo email** — cả hai cùng 5 lần/giờ.
   Nghĩa là cả một văn phòng đi chung một địa chỉ IP chỉ xin được 5 mã mỗi giờ: người thứ
   hai trong công ty đã bị chặn. Đúng cái bẫy FR-057a cảnh báo, chỉ là ở luồng OTP. Đã
   tách thành `OTP_REQUEST_MAX_PER_EMAIL` (5) và `OTP_REQUEST_MAX_PER_IP` (50).

6. **Bộ đếm chống dò trên Redis sống qua các lần chạy test** — cửa sổ tính bằng giờ và mọi
   request e2e đều từ cùng một IP, nên lần chạy thứ hai kế thừa số đếm của lần thứ nhất và
   bắt đầu đỏ. Loại flaky rất khó truy vì nó phụ thuộc vào việc trước đó đã chạy bao nhiêu
   lần. Đã thêm `test/e2e-global-setup.ts` xoá bộ đếm trước mỗi lần chạy; đã xác nhận bằng
   ba lần chạy liên tiếp đều 29/29.

### Một thay đổi về hạ tầng kiểm thử

`vitest.config.e2e.ts` nay đặt `fileParallelism: false`. Các tệp e2e dùng chung một
PostgreSQL, nên chạy song song thì chúng đọc thấy dữ liệu của nhau: phép đếm tài khoản bắt
nhầm user do tệp khác tạo, và bài bật Organization thứ hai làm luồng đăng nhập của tệp khác
trả lỗi nhập nhằng. Tuần tự hoá là cách đúng khi chưa có database riêng cho từng worker.

### Vòng code review — 12 phát hiện, 11 đã sửa

`/code-review` ở mức high soi toàn bộ diff. Kết quả: không có phát hiện nào sai, nhưng mức
độ thì chênh nhau nhiều. Một bug chức năng người dùng gặp ngay, hai bug làm hệ thống tự
khoá mình, phần còn lại là làm yếu cơ chế chống lạm dụng.

| # | Phát hiện | Hậu quả thật | Xử lý |
| --- | --- | --- | --- |
| 1 | `replaceRole` xoá hết vai trò rồi chèn, **không trong giao dịch** | Hỏng giữa chừng → tài khoản còn ZERO vai trò → đăng nhập bị từ chối, guard 403, **không có đường tự khôi phục** | Bọc `runInTransaction` |
| 2 | Seed tìm Organization **theo slug**, migration lại chèn sẵn slug mặc định | Operator đặt `ORGANIZATION_SLUG` khác → tạo Organization thứ hai → `getSingleActiveOrganizationId` ném lỗi → **toàn bộ cửa đăng nhập trả 503** | Tìm theo trạng thái ACTIVE, đổi tên tổ chức sẵn có thay vì tạo thêm; ném lỗi rõ ràng nếu đã có >1 |
| 3 | `VerificationCode` lưu và so khớp email **nguyên văn**, trong khi `User` tra bằng `lower(email)` | Xin mã bằng `Alice@x.com`, đặt lại bằng `alice@x.com` → không tìm thấy mã. **Người dùng hợp lệ cầm đúng mã vẫn bị từ chối** | Chuẩn hoá email một lần trong service, dùng cho OTP + bộ đếm. Có bài hồi quy, đã kiểm chứng là đỏ khi gỡ bản vá |
| 4 | Tiêu huỷ mã OTP cũng so khớp nguyên văn | FR-055 không giữ: người cầm mã cũ vẫn ghi đè được mật khẩu admin vừa đặt lại | Theo #3 |
| 5 | Bộ đếm chống dò khoá theo email nguyên văn | Đổi hoa thường là có hạn mức gửi OTP mới → vượt ngưỡng chống dội mã | Theo #3 |
| 6 | `IncrementWithExpiry` gọi `INCR` rồi `EXPIRE` rời nhau | Tiến trình chết giữa hai lệnh → khoá không có TTL, và vì TTL chỉ đặt khi giá trị =1 nên **không bao giờ được sửa**: email đó bị chặn vĩnh viễn khỏi quên mật khẩu | Gộp thành một script Lua |
| 7 | Đăng nhập thành công xoá **cả bộ đếm IP** | Kẻ tấn công có một tài khoản hợp lệ spray mật khẩu lên hàng loạt email, rồi đăng nhập tài khoản mình để xoá bộ đếm IP, lặp vô hạn | Chỉ xoá bộ đếm theo email |
| 8 | `catch {}` quanh `createIdentity` nuốt **mọi** lỗi | Sự cố cơ sở dữ liệu lúc đăng nhập social báo về là 422 đổ lỗi người dùng, không log gì | Thu hẹp bằng `isUniqueConstraintPrismaError` |
| 9 | `logout` lấy danh tính từ **refresh token người gọi gửi lên** | Ai giữ một refresh token cũ của người khác đẩy được người đó ra khỏi hệ thống, lặp tới khi JWT hết hạn | Lấy từ access token của chính người gọi; bỏ hẳn tham số refresh token |
| 10 | `cachedOrganizationId` nhớ vĩnh viễn trong tiến trình | Phép kiểm "đúng một Organization" chỉ chạy một lần trong đời tiến trình | Bỏ cache |
| 11 | `incrementFailedAttempts` dùng `update` → ném P2025 | Hai yêu cầu sai mã song song, cái sau nhận **500** thay vì 422 | Chuyển `updateMany`, trả `null` |
| 12 | `findVerificationCode` không `orderBy` | Mã nào được xác thực trở nên không xác định | Thêm `orderBy createdAt desc` |

**Chưa sửa**: `replaceRole` dùng xoá cứng trong khi mọi đường đọc đều lọc `deletedAt: null`
— lệch quy ước xoá mềm. Giữ nguyên vì dòng bị xoá biến mất hoàn toàn nên không sai về hành
vi, và đổi sang xoá mềm sẽ kéo theo việc mọi truy vấn vai trò phải xử lý nhiều dòng chết.

Sau vòng này: **30/30 e2e** (thêm 1 bài hồi quy cho #3), lint 0 lỗi, tsc sạch, build xanh.

### Ba chỗ triển khai lệch khỏi mô tả task

1. **T005** — `prisma migrate dev --create-only` cần database và shadow database, mà lúc
   viết code chưa có. Migration **viết tay toàn bộ**, có xử lý database đã có dữ liệu
   (thêm cột nullable → điền → NOT NULL). Đã xác minh áp dụng sạch trên database rỗng.

2. **T025** — task nói đặt kiểm tra "nhiều hơn một Organization" vào `AccessTokenGuard`.
   Sai chỗ: guard chạy cho request **đã xác thực**, ở đó Organization lấy từ bản ghi tài
   khoản nên không bao giờ nhập nhằng. Chỗ nhập nhằng là luồng **đăng nhập công khai**, mà
   route đó `@IsPublic()` nên guard không hề chạy. Đã hiện thực thành
   `SharedOrganizationRepository.getSingleActiveOrganizationId()`.

3. **T038 / T075** — task nói dùng Guard. Guard chạy **trước** controller, lúc đó chưa biết
   mật khẩu đúng hay sai, nên không làm được việc "sai thì làm chậm". Đã làm thành
   `auth-throttle.service.ts`, gọi từ giữa luồng nghiệp vụ.

### Gom tệp kiểm thử

tasks.md liệt kê 9 tệp e2e riêng; thực tế gom thành 5 tệp theo chủ đề cộng một tệp tiện ích
`test/helpers/auth-e2e.helper.ts`. Mọi kịch bản vẫn có mặt đầy đủ, tổng 29 bài.

### Một lỗi có sẵn đã sửa luôn

`test/app.e2e-spec.ts` import `App` từ `supertest/types` — không phân giải được dưới
`moduleResolution: nodenext`, nên `npx tsc --noEmit -p tsconfig.json` đã hỏng từ trước khi
feature này bắt đầu.

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup)          ─── không phụ thuộc gì, bắt đầu ngay
   │
   ▼
Phase 2 (Foundational)   ─── CHẶN mọi user story
   │
   ▼
Phase 3 (US2 — đăng nhập mật khẩu)   ← kiểm thử được bằng tài khoản seed
   │
   ▼
Phase 4 (US1 — admin cấp quyền)      ← 🎯 MVP hoàn chỉnh tại đây
   │
   ├──────────────┬──────────────┐
   ▼              ▼              ▼
Phase 5        Phase 6        Phase 7
(US4 thu hồi)  (US3 social)   (US5 mật khẩu)   ← ba nhánh song song được
   │              │              │
   └──────────────┴──────────────┘
                  │
                  ▼
            Phase 8 (US6 quản trị)
                  │
                  ▼
            Phase 9 (Polish)
```

### Phụ thuộc giữa các story

| Story | Phụ thuộc | Lý do |
| --- | --- | --- |
| **US2** (P1) | Chỉ Phase 1 + 2 | Kiểm thử được bằng tài khoản admin do seed tạo |
| **US1** (P1) | US2 | Phải đăng nhập được bằng admin mới gọi được endpoint quản trị |
| **US4** (P1) | US1 | Cần có tài khoản để thu hồi, và cần module quản trị đã tồn tại |
| **US3** (P1) | US1 | Cần tài khoản đã được cấp quyền để liên kết nhà cung cấp vào |
| **US5** (P2) | US2 | Đổi mật khẩu cần đăng nhập; đặt lại mật khẩu cần tài khoản |
| **US6** (P2) | US1 | Mở rộng module quản trị do US1 dựng |

US4, US3, US5 **không phụ thuộc lẫn nhau** — ba người làm song song được sau khi US1 xong.

### Cơ hội song song

- **Phase 1**: T010–T014, T016 song song được (khác tệp). T001–T004 cùng sửa `schema.prisma` nên **không** song song
- **Phase 2**: T020, T021, T023 song song được. T018 → T019 tuần tự. T022 → T025 tuần tự (cùng tệp guard)
- **Phase 3**: T026–T027 song song; T028–T030 song song
- **Phase 6**: T059–T061 song song (ba tệp oauth khác nhau)
- **Phase 9**: T087–T089 song song

### Chống chỉ định song song

| Không song song | Vì |
| --- | --- |
| T001–T004 | Cùng sửa `prisma/schema.prisma` |
| T022 và T025 | Cùng sửa `access-token.guard.ts` |
| Mọi task `seed:permissions` | Thao tác tuần tự trên cùng bảng và cùng cache |
| T032, T033, T034 | Cùng sửa `auth.service.ts` |

---

## Implementation Strategy

### MVP = US2 + US1 (không phải một story đơn lẻ)

1. Phase 1 (Setup) → Phase 2 (Foundational)
2. Phase 3 (US2) → **dừng, kiểm chứng**: đăng nhập bằng tài khoản seed
3. Phase 4 (US1) → **dừng, kiểm chứng**: admin cấp quyền, người được cấp đăng nhập được
4. Triển khai/demo được tại đây

Spec tự nói hai story này hợp lại mới thành "lát cắt nhỏ nhất tạo thành một sản phẩm dùng
được". Dừng sau một mình US2 thì chưa ai ngoài admin seed vào được; dừng sau một mình US1 thì
không kiểm chứng được gì.

### Giao hàng tăng dần

| Mốc | Có thêm gì |
| --- | --- |
| Sau Phase 4 | 🎯 MVP — cấp quyền + đăng nhập mật khẩu |
| Sau Phase 5 | Vòng đời khép kín — thu hồi được quyền |
| Sau Phase 6 | Ba cửa đăng nhập đầy đủ |
| Sau Phase 7 | Mật khẩu tạm không còn là rủi ro dài hạn |
| Sau Phase 8 | Vận hành đầy đủ cho admin |

**Khuyến nghị**: đừng lên production trước Phase 5. Cấp được quyền mà không thu hồi được là
lỗ hổng, không phải tính năng chưa hoàn chỉnh — spec xếp US4 cùng mức P1 với US1 chính vì lý
do đó.

---

## Notes

- `[P]` = khác tệp, không phụ thuộc task chưa xong
- Mỗi phase thêm route đều kết thúc bằng seed quyền + xoá cache. **Đừng gộp lại làm một lần ở cuối** — làm thế thì không story nào kiểm thử độc lập được
- Ba nơi kiểm thử đầu-cuối là **bắt buộc**, không phải tuỳ chọn: ràng buộc duy nhất không phân biệt hoa thường (T040), hai đăng nhập social song song (T058), và ghi đè mã OTP giữa hai Organization (T087). Bản giả lập không tái hiện được, nên kiểm ở tầng đơn vị sẽ luôn xanh kể cả khi lỗi thật tồn tại
- Commit sau mỗi task hoặc mỗi nhóm hợp lý; dừng ở bất kỳ checkpoint nào để kiểm chứng
