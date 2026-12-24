import { Container, Page } from "./page";
import "./desk.css";

/** Help, safety and legal pages: the title on the left, and one narrow column under a reading lamp. */
export function Desk({
  title,
  lead,
  aside,
  children,
}: {
  title: string;
  lead?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Page>
      <Container className="desk">
        <header>
          <h1 className="font-display text-display-l text-balance [&:lang(gu)]:leading-[1.16] [&:lang(hi)]:leading-[1.16]">
            {title}
          </h1>
          {lead && (
            <p className="text-fg-2 mt-5 max-w-[44ch] text-[clamp(16.5px,1.2vw,20px)] leading-relaxed">
              {lead}
            </p>
          )}
        </header>
        <div className="desk-lit">{children}</div>
        {aside && <div className="desk-aside">{aside}</div>}
      </Container>
    </Page>
  );
}
