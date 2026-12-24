import Image from "next/image";
import Link from "next/link";
import "./kept-stub.css";

/** A stub you keep: the next visit held up large, or an old one pinned on the wall. */
export function KeptStub({
  href,
  title,
  image,
  when,
  where,
  seats,
  paid,
  status,
  off,
  next,
}: {
  href: string;
  title: string;
  image: string;
  when: string;
  where: string;
  seats: string[];
  paid: string;
  status?: string;
  off?: boolean;
  next?: boolean;
}) {
  return (
    <Link href={href} className="ks" data-off={off || undefined} data-next={next || undefined}>
      <span className="ks-art">
        <Image
          src={image}
          alt=""
          fill
          sizes={next ? "240px" : "(min-width: 700px) 300px, 50vw"}
          unoptimized={!image.startsWith("https://image.tmdb.org/")}
        />
      </span>
      <span className="ks-text">
        <b>{title}</b>
        <span>{when}</span>
        <span>{where}</span>
        <span className="ks-foot">
          <span className="ks-seats">{seats.join(" ")}</span>
          <span>{status ?? paid}</span>
        </span>
      </span>
    </Link>
  );
}
