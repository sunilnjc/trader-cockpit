import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const defaults = { fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function GridIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>; }
export function TradesIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M4 17V8m0 0L1.8 10.2M4 8l2.2 2.2M20 7v9m0 0-2.2-2.2M20 16l2.2-2.2M9 5h6M9 12h6M9 19h6"/></svg>; }
export function LinkIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/></svg>; }
export function RefreshIcon({ size = 18, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M20 6v5h-5"/><path d="M18.5 15A8 8 0 1 1 19 8.5L20 11"/></svg>; }
export function ChevronDown({ size = 16, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="m7 10 5 5 5-5"/></svg>; }
export function ArrowUpRight({ size = 16, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M7 17 17 7M7 7h10v10"/></svg>; }
export function AlertIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.8 2.1 18a2 2 0 0 0 1.7 3h16.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/></svg>; }
export function CheckIcon({ size = 18, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="m5 12 4 4L19 6"/></svg>; }
export function SearchIcon({ size = 18, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>; }
export function FilterIcon({ size = 18, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M4 6h16M7 12h10M10 18h4"/></svg>; }
export function CloseIcon({ size = 18, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="m6 6 12 12M18 6 6 18"/></svg>; }
export function MoreIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/></svg>; }
export function WalletIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M4 6h14a2 2 0 0 1 2 2v10H4a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 4.5 4H17"/><path d="M16 11h6v4h-6a2 2 0 0 1 0-4Z"/></svg>; }
export function SparkIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="m12 3 1.2 4.3a5 5 0 0 0 3.5 3.5L21 12l-4.3 1.2a5 5 0 0 0-3.5 3.5L12 21l-1.2-4.3a5 5 0 0 0-3.5-3.5L3 12l4.3-1.2a5 5 0 0 0 3.5-3.5L12 3Z"/></svg>; }
export function EyeIcon({ size = 20, ...props }: IconProps) { return <svg {...defaults} width={size} height={size} {...props}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg>; }
export function LogoMark({ size = 36, ...props }: IconProps) { return <svg width={size} height={size} viewBox="0 0 36 36" fill="none" {...props}><rect width="36" height="36" rx="11" fill="currentColor"/><path d="M9 21.5 14 16l3.6 3.7L27 10" stroke="#061619" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M21 10h6v6" stroke="#061619" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
