import type { ComponentPropsWithRef } from "react";

type Variant = "default" | "dark" | "quiet" | "plain" | "floating";

interface ButtonClassOptions {
  className?: string;
  compact?: boolean;
  danger?: boolean;
  destructive?: boolean;
  variant?: Variant;
}

/**
 * The classes for the app's button look, for elements that cannot be a
 * `Button`, such as a router `Link` (its typed `to` and `search` stay checked).
 */
export const buttonClass = ({
  className,
  compact = false,
  danger = false,
  destructive = false,
  variant = "default",
}: ButtonClassOptions = {}) =>
  [
    "button",
    VARIANT_CLASS[variant],
    compact ? "compact" : "",
    danger ? "danger" : "",
    destructive ? "destructive" : "",
    "press",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

type ButtonProps = ComponentPropsWithRef<"button"> & {
  compact?: boolean;
  /** Red text, for actions that remove or discard something. */
  danger?: boolean;
  /** Red fill, for the confirming action of a dangerous dialog. */
  destructive?: boolean;
  variant?: Variant;
};

const VARIANT_CLASS: Record<Variant, string> = {
  default: "",
  dark: "dark",
  quiet: "quiet",
  plain: "plain",
  floating: "floating",
};

/**
 * The app's pill button. Its look comes from the `.button` rules in
 * app.css. `type` is passed through unchanged, so a button inside a form
 * still submits it when it has no type.
 */
export const Button = ({
  className,
  compact = false,
  danger = false,
  destructive = false,
  variant = "default",
  ...props
}: ButtonProps) => (
  <button
    className={buttonClass({
      className,
      compact,
      danger,
      destructive,
      variant,
    })}
    {...props}
  />
);

type IconButtonProps = ComponentPropsWithRef<"button"> & {
  /** A round surface behind the icon, for use over photos and content. */
  raised?: boolean;
};

/** A square, icon-only button (`.icon-button`). Give it an aria-label. */
export const IconButton = ({
  className,
  raised = false,
  ...props
}: IconButtonProps) => {
  const classes = [
    "icon-button",
    raised ? "raised" : "",
    "press",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  return <button className={classes} {...props} />;
};
