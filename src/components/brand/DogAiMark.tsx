import React from 'react';

interface DogAiMarkProps {
  className?: string;
  size?: number;
  strokeOnly?: boolean;
}

/**
 * Geometric monochrome emblem for DOG AI — angular architectural silhouette
 * inspired by precision optics and an abstract hound profile.
 */
export const DogAiMark: React.FC<DogAiMarkProps> = ({
  className = '',
  size = 24,
  strokeOnly = false,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer precision aperture octagon */}
      <polygon
        points="10,2.5 22,2.5 29.5,10 29.5,22 22,29.5 10,29.5 2.5,22 2.5,10"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeOpacity="0.38"
      />
      {/* Left and right angular ear facets */}
      <path
        d="M8.5 14.5L10.6 6.8L15.1 11.4H16.9L21.4 6.8L23.5 14.5L21 21.8L16 25.4L11 21.8L8.5 14.5Z"
        fill={strokeOnly ? 'none' : 'currentColor'}
        fillOpacity={strokeOnly ? 0 : 0.14}
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="miter"
      />
      {/* Center horizon optical slit & nose anchor */}
      <path
        d="M12.4 15.8H14.5M17.5 15.8H19.6M16 19.2L17.4 20.6L16 22L14.6 20.6L16 19.2Z"
        fill={strokeOnly ? 'none' : 'currentColor'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
};
