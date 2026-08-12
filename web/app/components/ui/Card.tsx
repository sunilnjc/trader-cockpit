import type { HTMLAttributes, ReactNode } from "react";

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "article" | "div" | "section";
  interactive?: boolean;
}

export function Card({
  as: Component = "section",
  interactive = false,
  className,
  ...props
}: CardProps) {
  return (
    <Component
      className={cx("ui-card", interactive && "ui-card--interactive", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("ui-card__header", className)} {...props} />;
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("ui-card__body", className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("ui-card__footer", className)} {...props} />;
}

export function CardTitle({
  as: Component = "h2",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & {
  as?: "h2" | "h3" | "h4";
  children: ReactNode;
}) {
  return (
    <Component className={cx("ui-card__title", className)} {...props}>
      {children}
    </Component>
  );
}

export function CardDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cx("ui-card__description", className)} {...props} />;
}
