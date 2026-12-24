import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'
import App from './App'
import { api, initApi } from './api'

await initApi()

createRoot(document.getElementById('root')!).render(
  api ? (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  ) : (
    <p className="empty">Supabase 연결 정보가 없습니다. 환경 변수 VITE_SUPABASE_URL과 VITE_SUPABASE_KEY를 등록한 뒤 다시 배포해주세요.</p>
  ),
)
