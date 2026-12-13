/**
 * The one button for BharatByte. Variants: primary (indigo, one per card), secondary
 * (outline), ghost (quiet text), danger (destructive), warning (soft amber), family
 * (filled teal), familyOutline (teal outline) and link (indigo text link). Sizes: md
 * (48px, family screens) and elder (64px, elder screens). Pass href to render a link.
 * Always an icon + a visible text label.
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "warning"
  | "family"
  | "familyOutline"
  | "link";
export type ButtonSize = "md" | "elder";

const BASE =
  "inline-flex max-w-full min-w-0 items-center justify-center gap-2 rounded-control border font-bold " +
  "transition-[colors,transform] duration-100 ease-out disabled:cursor-not-allowed disabled:opacity-50 " +
  "active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none text-center";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-primary bg-primary text-white hover:bg-primary-hover hover:border-primary-hover",
  secondary: "border-line bg-surface text-primary hover:border-primary hover:bg-primary-soft",
  ghost: "border-transparent bg-transparent text-primary hover:bg-primary-soft",
  danger: "border-danger bg-surface text-danger-ink hover:bg-danger-soft",
  warning: "border-warning/40 bg-warning-soft text-warning-ink hover:border-warning",
  // Teal = family (Tell my family, Connect, I'm done)
  family: "border-success-strong bg-success-strong text-white hover:bg-success-ink hover:border-success-ink",
  familyOutline: "border-success-strong bg-surface text-success-ink hover:bg-success-soft",
  // Quiet indigo text link that still has a full-size tap target
  link: "border-transparent bg-transparent text-primary underline underline-offset-4 hover:bg-primary-soft",
};

const SIZES: Record<ButtonSize, string> = {
  md: "min-h-12 px-4 py-2 text-[16px]",
  elder: "min-h-16 px-3 py-3 text-[calc(20px*var(--text-scale))] sm:px-5",
};

const ICON_SIZES: Record<ButtonSize, string> = {
  md: "h-5 w-5",
  elder: "h-6 w-6",
};

/** Shared class string, for the rare element that cannot be a <Button>. */
export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  fullWidth = false
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${fullWidth ? "w-full" : ""}`;
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & {
    href?: undefined;
  };

type LinkButtonProps = CommonProps & {
  href: string;
  "aria-label"?: string;
  external?: boolean;
  onClick?: () => void;
};

export function Button(props: ButtonProps | LinkButtonProps) {
  const classes = `${buttonClasses(props.variant, props.size, props.fullWidth)} ${props.className ?? ""}`;
  const Icon = props.icon;
  const content = (
    <>
      {Icon && <Icon className={`${ICON_SIZES[props.size ?? "md"]} shrink-0`} aria-hidden="true" />}
      <span className="min-w-0">{props.children}</span>
    </>
  );

  if (props.href !== undefined) {
    const { href, external, onClick } = props;
    if (external || /^(tel:|https?:|mailto:)/.test(href)) {
      return (
        <a
          href={href}
          aria-label={props["aria-label"]}
          onClick={onClick}
          className={classes}
          {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={href} aria-label={props["aria-label"]} onClick={onClick} className={classes}>
        {content}
      </Link>
    );
  }

  // Everything that is not one of our own props goes onto the <button>.
  const htmlProps: Record<string, unknown> = { ...props };
  for (const key of ["variant", "size", "icon", "fullWidth", "className", "children", "href"]) {
    delete htmlProps[key];
  }
  return (
    <button
      {...(htmlProps as ButtonHTMLAttributes<HTMLButtonElement>)}
      type={props.type ?? "button"}
      className={classes}
    >
      {content}
    </button>
  );
}
