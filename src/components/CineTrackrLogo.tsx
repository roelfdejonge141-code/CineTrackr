interface CineTrackrLogoProps {
  className?: string;
}

export function CineTrackrLogo({ className = 'w-7 h-7' }: CineTrackrLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="7.5"
        className="fill-[#1D1D20] dark:fill-[#242429] stroke-transparent dark:stroke-white/15"
      />
      {/* Top film sprocket notches */}
      <rect x="6.5" y="6" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="11.5" y="6" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="17.5" y="6" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="22.5" y="6" width="3" height="2" rx="0.75" fill="#77767B" />
      {/* Inner cinema frame */}
      <rect
        x="6.5"
        y="10.25"
        width="19"
        height="11.5"
        rx="2.25"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      {/* Play / projection triangle accent */}
      <path
        d="M14.25 13.4L19.1 16L14.25 18.6V13.4Z"
        fill="#F59E0B"
      />
      {/* Bottom ledger line & sprocket notches */}
      <rect x="6.5" y="24" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="11.5" y="24" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="17.5" y="24" width="3" height="2" rx="0.75" fill="#77767B" />
      <rect x="22.5" y="24" width="3" height="2" rx="0.75" fill="#77767B" />
    </svg>
  );
}
