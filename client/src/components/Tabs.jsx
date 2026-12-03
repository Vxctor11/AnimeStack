import { Link } from 'react-router'

// Pestañas como enlaces (el estado vive en la URL, así se pueden compartir y usar "atrás").
export default function Tabs({ tabs, current, label }) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          className={tab.id === current ? 'tab active' : 'tab'}
          aria-current={tab.id === current ? 'page' : undefined}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  )
}
