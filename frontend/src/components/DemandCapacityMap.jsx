import { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './DemandCapacityMap.css'

function getStatusColor(status) {
  if (status === 'Skilling Desert / High Shortfall') return '#dc2626'
  if (status === 'Moderate Shortfall') return '#d97706'
  return '#16a34a'
}

function getStatusPillClass(status) {
  if (status === 'Skilling Desert / High Shortfall') return 'desert'
  if (status === 'Moderate Shortfall') return 'moderate'
  return 'balanced'
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildPopupHtml(area) {
  const shortfallLabel = area.capacity_gap > 0
    ? `${area.capacity_gap} shortfall`
    : area.capacity_gap < 0
      ? `${Math.abs(area.capacity_gap)} surplus`
      : '0 (Balanced)'

  return `
    <div class="geo-popup">
      <h4>${escapeHtml(area.area_name)}</h4>
      <div class="geo-popup-grid">
        <span>School Adoption (Demand)</span><strong>${area.school_adoption_demand}</strong>
        <span>Skill Dev (Capacity)</span><strong>${area.skill_dev_capacity}</strong>
        <span>Impact Hiring</span><strong>${area.impact_hiring_count}</strong>
        <span>Net Shortfall</span><strong>${escapeHtml(shortfallLabel)}</strong>
        <span>Status</span><strong>${escapeHtml(area.status)}</strong>
      </div>
    </div>
  `
}

export default function DemandCapacityMap() {
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const layersRef = useRef({
    demand: null,
    capacity: null,
    gap: null,
    hiring: null,
  })
  const markerByAreaRef = useRef(new Map())

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [layers, setLayers] = useState({
    demand: true,
    capacity: true,
    gap: true,
    hiring: true,
  })

  const fetchGeoData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/geo/demand-capacity')
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.error || `Failed to load geo data (${response.status})`)
      }
      const data = await response.json()
      setReport(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchGeoData()
  }, [fetchGeoData])

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
      scrollWheelZoom: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map)

    layersRef.current = {
      demand: L.layerGroup().addTo(map),
      capacity: L.layerGroup().addTo(map),
      gap: L.layerGroup().addTo(map),
      hiring: L.layerGroup().addTo(map),
    }

    mapInstanceRef.current = map

    return () => {
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !report) return

    const { demand, capacity, gap, hiring } = layersRef.current
    demand.clearLayers()
    capacity.clearLayers()
    gap.clearLayers()
    hiring.clearLayers()
    markerByAreaRef.current.clear()

    const areas = report.areas || []
    const bounds = []

    for (const area of areas) {
      const latLng = [area.lat, area.lng]
      bounds.push(latLng)
      const popupHtml = buildPopupHtml(area)

      if (layers.demand && area.school_adoption_demand > 0) {
        const demandRadius = Math.min(60000, 14000 + area.school_adoption_demand * 4500)
        L.circle(latLng, {
          radius: demandRadius,
          color: '#f97316',
          weight: 1,
          opacity: 0.45,
          fillColor: '#fb923c',
          fillOpacity: 0.25,
        })
          .bindPopup(popupHtml)
          .addTo(demand)
      }

      if (layers.capacity && area.skill_dev_capacity > 0) {
        const capRadius = Math.min(24, 7 + Math.sqrt(area.skill_dev_capacity) * 3)
        L.circleMarker(latLng, {
          radius: capRadius,
          color: '#1d4ed8',
          weight: 2,
          fillColor: '#3b82f6',
          fillOpacity: 0.55,
        })
          .bindPopup(popupHtml)
          .addTo(capacity)
      }

      if (layers.gap) {
        const statusColor = getStatusColor(area.status)
        const marker = L.circleMarker(latLng, {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: statusColor,
          fillOpacity: 0.95,
        })
          .bindPopup(popupHtml)
          .bindTooltip(`${area.area_name}: ${area.status}`, { direction: 'top' })
          .addTo(gap)
        markerByAreaRef.current.set(area.area_key, marker)
      }

      if (layers.hiring && area.impact_hiring_count > 0) {
        const hiringLatLng = [area.lat + 0.08, area.lng + 0.08]
        L.circleMarker(hiringLatLng, {
          radius: Math.min(18, 6 + area.impact_hiring_count * 1.5),
          color: '#5b21b6',
          weight: 2,
          fillColor: '#8b5cf6',
          fillOpacity: 0.75,
        })
          .bindPopup(popupHtml)
          .addTo(hiring)
      }
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 10)
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 })
    }
  }, [report, layers])

  const focusArea = (area) => {
    const map = mapInstanceRef.current
    if (!map) return
    map.setView([area.lat, area.lng], 10, { animate: true })
    const marker = markerByAreaRef.current.get(area.area_key)
    if (marker) {
      marker.openPopup()
    }
  }

  const summary = report?.summary || {
    total_records: 0,
    geocoded_records: 0,
    unresolved_addresses: 0,
    area_count: 0,
    top_underserved_area: null,
  }
  const areas = report?.areas || []

  return (
    <section className="geo-view" aria-label="Demand vs. Capacity Map">
      <div className="geo-header">
        <div>
          <h2>Demand vs. Capacity Geographical Map</h2>
          <p>Approximate area-level comparison of School Adoption demand, Skill Development capacity, and Impact Hiring outcomes.</p>
        </div>
        <button type="button" className="secondary-button" onClick={fetchGeoData} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh map data'}
        </button>
      </div>

      {error && <div className="error-banner" role="alert">{error}</div>}

      <div className="geo-summary-bar">
        <div className="geo-summary-card">
          <span>Geocoded records</span>
          <strong>{summary.geocoded_records} / {summary.total_records}</strong>
          <small>Across {summary.area_count} detected area(s)</small>
        </div>
        <div className="geo-summary-card">
          <span>Unresolved addresses</span>
          <strong>{summary.unresolved_addresses}</strong>
          <small>Skipped gracefully without failing batch</small>
        </div>
        <div className={`geo-summary-card ${summary.top_underserved_area ? 'alert' : ''}`}>
          <span>Top underserved area</span>
          <strong>{summary.top_underserved_area ? summary.top_underserved_area.area_name : 'None'}</strong>
          <small>
            {summary.top_underserved_area
              ? `Shortfall of ${summary.top_underserved_area.capacity_gap} (Demand ${summary.top_underserved_area.school_adoption_demand} vs Capacity ${summary.top_underserved_area.skill_dev_capacity})`
              : 'No capacity shortfall detected'}
          </small>
        </div>
      </div>

      <div className="geo-controls-panel">
        <div className="geo-layer-toggles" role="group" aria-label="Map layers">
          <label className="geo-toggle">
            <input
              type="checkbox"
              checked={layers.demand}
              onChange={(event) => setLayers({ ...layers, demand: event.target.checked })}
            />
            <span className="geo-swatch demand" />
            School Adoption (Demand)
          </label>
          <label className="geo-toggle">
            <input
              type="checkbox"
              checked={layers.capacity}
              onChange={(event) => setLayers({ ...layers, capacity: event.target.checked })}
            />
            <span className="geo-swatch capacity" />
            Skill Development (Capacity)
          </label>
          <label className="geo-toggle">
            <input
              type="checkbox"
              checked={layers.gap}
              onChange={(event) => setLayers({ ...layers, gap: event.target.checked })}
            />
            <span className="geo-swatch gap" />
            Capacity Gap / Skilling Deserts
          </label>
          <label className="geo-toggle">
            <input
              type="checkbox"
              checked={layers.hiring}
              onChange={(event) => setLayers({ ...layers, hiring: event.target.checked })}
            />
            <span className="geo-swatch hiring" />
            Impact Hiring Overlay
          </label>
        </div>

        <div className="geo-legend">
          <span><i style={{ background: '#dc2626' }} />Skilling Desert / High Shortfall</span>
          <span><i style={{ background: '#d97706' }} />Moderate Shortfall</span>
          <span><i style={{ background: '#16a34a' }} />Balanced / Surplus</span>
        </div>
      </div>

      <div className="geo-map-card">
        <div ref={mapContainerRef} className="geo-map-container" />
      </div>

      <div className="geo-table-card">
        <h3>Regional Breakdown ({areas.length})</h3>
        {areas.length > 0 ? (
          <div className="geo-table-wrap">
            <table className="geo-table">
              <thead>
                <tr>
                  <th>Detected Area</th>
                  <th>School Adoption (Demand)</th>
                  <th>Skill Dev (Capacity)</th>
                  <th>Impact Hiring</th>
                  <th>Net Shortfall</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((area) => (
                  <tr key={area.area_key} onClick={() => focusArea(area)}>
                    <td><strong>{area.area_name}</strong></td>
                    <td>{area.school_adoption_demand}</td>
                    <td>{area.skill_dev_capacity}</td>
                    <td>{area.impact_hiring_count}</td>
                    <td>{area.capacity_gap}</td>
                    <td>
                      <span className={`geo-status-pill ${getStatusPillClass(area.status)}`}>
                        {area.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">No geocoded area records available yet.</p>
        )}
      </div>
    </section>
  )
}
