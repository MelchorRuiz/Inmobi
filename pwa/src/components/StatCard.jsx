import './StatCard.css';

export default function StatCard({ icon, value, label, iconBg, iconColor }) {
  return (
    <div className="stat-overview-card">
      <div className="stat-icon-box" style={{ background: iconBg || '#f0f7f6', color: iconColor || '#3E9B94' }}>
        {icon}
      </div>
      <div>
        <span className="stat-number">{value}</span>
        <span className="stat-lbl">{label}</span>
      </div>
    </div>
  );
}