// Server-side markdown renderer using `marked`.
// marked mặc định escape HTML — content do dev viết, không từ user input,
// nên an toàn dùng dangerouslySetInnerHTML. Nếu sau này render user content,
// phải sanitize trước (e.g. isomorphic-dompurify).
import { marked } from 'marked';
import { cn } from '@/lib/utils';

type Props = {
  content: string;
  className?: string;
};

export function MarkdownRenderer({ content, className }: Props) {
  const html = marked.parse(content, { async: false }) as string;
  return (
    <article
      className={cn('prose max-w-none prose-headings:font-semibold prose-headings:text-foreground prose-p:text-foreground prose-li:text-foreground prose-a:text-foreground prose-strong:text-foreground dark:prose-invert', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
