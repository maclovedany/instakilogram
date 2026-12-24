# 사내 소통 게시판

React + Supabase + Vercel로 만든 사내 게시판입니다.

- 이메일 가입, 닉네임, 프로필 사진
- 분류(공지, 일상, 자료, 질문)가 있는 피드와 검색
- 사진·동영상·문서 첨부 (글당 10개, 파일당 50MB)
- 좋아요, 댓글, 답글, 실시간 알림
- 관리자: 공지 작성, 상단 고정, 모든 글·댓글 삭제, 회원 차단

## 1. Supabase 연결

1. [supabase.com](https://supabase.com/dashboard)에서 **New project**를 만듭니다. 지역은 Seoul을 고릅니다.
2. **SQL Editor**에 `supabase/schema.sql` 전체를 붙여넣고 **Run**을 누릅니다. 한 번만 실행합니다.
3. **Authentication → Sign In / Providers → Email**에서 **Confirm email**을 끕니다.
   Supabase 기본 메일은 직원들에게 발송되지 않으므로, 켜 두면 가입을 마칠 수 없습니다.
4. `.env.example`을 복사해 `.env.local`을 만들고 두 값을 채웁니다.
   - `VITE_SUPABASE_URL`: 프로젝트 URL
   - `VITE_SUPABASE_KEY`: **Publishable key** (또는 anon key)
   - `secret`, `service_role` 키는 절대 넣지 마세요. 모든 데이터가 노출됩니다.
5. 개발 서버를 다시 켜고 **가장 먼저 본인이 가입**합니다. 첫 가입자가 관리자가 됩니다.

## 2. 내 컴퓨터에서 실행

```powershell
npm install
```

```powershell
npm run dev
```

`.env.local`이 없으면 가짜 데이터로 움직이는 체험 모드로 열립니다.

## 3. Vercel 배포

1. 이 폴더를 GitHub의 **비공개** 저장소에 올립니다.
2. Vercel에서 **Add New → Project**로 저장소를 가져옵니다. 설정은 자동으로 잡힙니다.
3. **Environment Variables**에 위의 두 값을 똑같이 등록하고 배포합니다.
4. Supabase **Authentication → URL Configuration**의 Site URL을 배포 주소로 바꿉니다.

## 운영 메모

관리자 추가와 비밀번호 초기화는 Supabase SQL Editor에서 합니다.

```sql
-- 관리자 추가
update public.profiles set role = 'admin' where nickname = '닉네임';

-- 비밀번호를 잊은 직원에게 임시 비밀번호 발급
update auth.users
set encrypted_password = extensions.crypt('임시비밀번호', extensions.gen_salt('bf'))
where email = '직원@example.com';
```

- **가입 제한이 없습니다.** 주소를 아는 사람은 누구나 가입해 글을 볼 수 있습니다. 직원이 모두 가입한 뒤 Supabase의 Authentication 설정에서 **Allow new users to sign up**을 끄면 더 이상 가입할 수 없습니다.
- 무료 요금제의 저장 공간은 전체 1GB입니다. 사진은 자동으로 줄여 저장하지만 동영상은 원본 그대로 저장됩니다.
- 서비스 이름은 `src/config.ts`와 `index.html`에서 바꿉니다.
