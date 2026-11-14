import React from 'react';

export interface UserStarIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  size?: number | string;
}

/**
 * UserStar single icon component (lucide-style 24x24 stroke-based SVG)
 * Depicts a user silhouette with an integrated star badge.
 */
export const UserStarIcon: React.FC<UserStarIconProps> = ({
  className = 'w-4 h-4',
  size = 24,
  ...props
}) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* User head */}
      <circle cx="10" cy="7" r="4" />
      {/* User body */}
      <path d="M3 21v-2a5 5 0 0 1 7-4.58" />
      {/* Integrated star badge on top-right */}
      <polygon
        points="19 11 20.24 13.51 23 13.91 21 15.86 21.47 18.61 19 17.31 16.53 18.61 17 15.86 15 13.91 17.76 13.51 19 11"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
};

export default UserStarIcon;
