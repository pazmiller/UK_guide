import type { ReactNode } from 'react';

type Props = {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
};

export default function GoogleSignInButton({ onClick, disabled, className = '', children = '用 Google 登录' }: Props) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2.5 rounded border border-[#747775] bg-white px-3 text-sm font-medium text-[#1f1f1f] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${className}`}>
      {/* Show the central 20px mark from Google's 40px light button at its native scale. */}
      <span aria-hidden="true" className="size-5 shrink-0 bg-[url('/logos/google-sign-in.png')] bg-size-[40px_40px] bg-center" />
      {children}
    </button>
  );
}
