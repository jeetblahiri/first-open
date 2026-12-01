import logo from '../assets/logo-iitmandi.jpg';

/** IIT Mandi logo on a white tile (the artwork has a white background). */
export const Mark = ({ size = 32 }: { size?: number }) => (
  <span className="logo-tile" style={{ height: size, padding: Math.max(2, size * 0.08) }}>
    <img src={logo} alt="IIT Mandi" style={{ height: '100%', width: 'auto', display: 'block' }} />
  </span>
);
