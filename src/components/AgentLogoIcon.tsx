import React from 'react';

interface AgentLogoIconProps {
  size?: number;
  className?: string;
}

/**
 * Custom geometric LORPH Agent vector mark — precision orbital diamond & directional execution core.
 */
export const AgentLogoIcon: React.FC<AgentLogoIconProps> = ({
  size = 16,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer precision hexagonal frame */}
      <path
        d="M12 2.5L20.25 7.25V16.75L12 21.5L3.75 16.75V7.25L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      {/* Directional command chevron */}
      <path
        d="M8.5 9.25L11.75 12L8.5 14.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Execution baseline */}
      <path
        d="M12.75 14.75H16"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};
