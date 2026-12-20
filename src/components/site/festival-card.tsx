import Image from "next/image";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

/** A festival tile lit by the still of its lead film. */
export function FestivalCard({
  href,
  name,
  dates,
  state,
  blurb,
  image,
  className,
}: {
  href: string;
  name: string;
  dates: string;
  state: string;
  blurb: string;
  image: string | null;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group bg-bg-2 relative isolate flex min-h-[280px] flex-col justify-end overflow-hidden rounded-[22px] p-[clamp(20px,2vw,30px)] transition-transform duration-500 ease-[var(--ease-out)] active:scale-[0.985]",
        className,
      )}
    >
      {image && (
        <Image
          src={image}
          alt=""
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          className="-z-10 object-cover transition-transform duration-[1.2s] ease-[var(--ease-out)] group-hover:scale-[1.04]"
        />
      )}
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(8_8_7/0.94)_0%,rgb(8_8_7/0.55)_45%,rgb(8_8_7/0.15)_100%)]"
      />
      <span className="glass mb-auto self-start rounded-full px-3 py-1 text-[13px] font-[620]">
        {state}
      </span>
      <h2 className="mt-10 text-[clamp(30px,3.4vw,52px)] leading-[0.95] font-[800] tracking-[-0.035em] [font-stretch:125%]">
        {name}
      </h2>
      <p className="text-amber mt-2 text-[14.5px] font-[620]">{dates}</p>
      <p className="text-fg-2 mt-2 max-w-[48ch] text-[15px]">{blurb}</p>
    </Link>
  );
}
