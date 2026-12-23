import type {Metadata} from 'next';
import './globals.css';
export const metadata: Metadata = {title:'ระบบอาคารสถานที่ | อนุบาลเคหะบางพลี',description:'แจ้งซ่อมและขอเตรียมสถานที่',robots:{index:false,follow:false}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="th"><body>{children}</body></html>}
