import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export type ContainerSize = "sm" | "md" | "lg" | "xl" | "full";

export interface ContainerProps extends HTMLAttributes<HTMLElement> {
  size?: ContainerSize;
  as?: "div" | "section" | "main" | "article";
  children: ReactNode;
}

const SIZE_CLASSES: Record<ContainerSize, string> = {
  sm: "max-w-3xl",
  md: "max-w-5xl",
  lg: "max-w-6xl",
  xl: "max-w-7xl",
  full: "max-w-full",
};

export function Container({
  size = "xl",
  as: Component = "div",
  className,
  children,
  ...rest
}: ContainerProps) {
  return (
    <Component
      className={cn("mx-auto w-full px-4 sm:px-6 lg:px-8", SIZE_CLASSES[size], className)}
      {...rest}
    >
      {children}
    </Component>
  );
}
