import { reportLink } from '../lib/report';

/** The only place that may use the report address, and only as a link a parent taps (scripts/lib/security.ts checks it). */
export function ReportLink({ voice, words }: { voice: string; words: string[] }) {
  const report = reportLink(voice, words);
  return (
    <div>
      <a className="btn btn-go" href={report.url} target="_blank" rel="noopener noreferrer">Báo lỗi {words.length} chữ</a>
      {report.whole && <p className="small">Nhiều chữ quá nên báo lỗi sẽ yêu cầu kiểm tra và đọc lại cả giọng này, không cần gửi nhiều lần.</p>}
      <p className="small">Mở GitHub với nội dung viết sẵn: tên giọng và các chữ sai, không có thông tin của bé. Đăng nhập GitHub rồi bấm gửi (Create). Báo lỗi này ai cũng xem được. Sau đó các chữ này được tự động đọc lại.</p>
    </div>
  );
}
