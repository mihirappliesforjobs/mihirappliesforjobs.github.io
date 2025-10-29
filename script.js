let propertyTypeChart = null
let priceDistributionChart = null
let map = null
let markersLayer = null

// Use Chart.js from global window object (loaded via CDN)
const Chart = window.Chart
// Use Leaflet from global window object (loaded via CDN)
const L = window.L

// Load data on page load
document.addEventListener("DOMContentLoaded", () => {
  loadSuburbData()

  // Allow Enter key to trigger search
  document.getElementById("suburbInput").addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      loadSuburbData()
    }
  })
})

async function loadSuburbData() {
  const suburbInput = document.getElementById("suburbInput").value.trim()

  if (!suburbInput) {
    showError("Please enter a suburb name")
    return
  }

  // Show loading, hide content and errors
  document.getElementById("loadingSpinner").classList.remove("d-none")
  document.getElementById("dashboardContent").classList.add("d-none")
  document.getElementById("errorAlert").classList.add("d-none")

  try {
    const corsProxy = "https://corsproxy.io/?"
    const apiUrl = `https://www.microburbs.com.au/report_generator/api/suburb/properties?suburb=${suburbInput}`
    const proxiedUrl = corsProxy + encodeURIComponent(apiUrl)
    console.log("Fetching URL:", proxiedUrl)

    const response = await fetch(proxiedUrl, {
      method: "GET",
      headers: {
        Authorization: "Bearer test",
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`)
    }

    const text = await response.text()
    const cleanText = text.replace(/\bNaN\b/g, "null") // Replace all standalone NaN with null

    let data
    try {
      data = JSON.parse(cleanText)
    } catch (err) {
      console.error("Error parsing JSON:", err)
      console.error("Cleaned response text:", cleanText)
      showError(`API returned invalid JSON data even after cleanup:\n${cleanText}`)
      document.getElementById("loadingSpinner").classList.add("d-none")
      return
    }

    document.getElementById("loadingSpinner").classList.add("d-none")
    displayDashboard(data, suburbInput)
  } catch (error) {
    console.error("Error:", error)
    document.getElementById("loadingSpinner").classList.add("d-none")
    showError(`Failed to load data for "${suburbInput}". Please check the suburb name and try again.`)
  }
}

function showError(message) {
  document.getElementById("errorMessage").textContent = message
  document.getElementById("errorAlert").classList.remove("d-none")
}

function displayDashboard(data, suburbName) {
  // Show dashboard
  document.getElementById("dashboardContent").classList.remove("d-none")

  // Update suburb name
  document.getElementById("suburbName").textContent = suburbName
  document.getElementById("lastUpdated").textContent = `Last updated: ${new Date().toLocaleDateString("en-AU", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })}`

  // Process 'results' array from API response
  const properties = data.results || []

  if (properties.length === 0) {
    showError("No property data available for this suburb")
    return
  }

  // Calculate metrics
  const prices = properties
    .map((p) => (typeof p.price === "number" && !isNaN(p.price) && p.price > 0 ? p.price : null))
    .filter((p) => p !== null)

  const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0
  const medianPrice = calculateMedian(prices)
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0

  // Update metric cards
  document.getElementById("totalProperties").textContent = properties.length.toLocaleString()
  document.getElementById("avgPrice").textContent = formatPrice(avgPrice)
  document.getElementById("medianPrice").textContent = formatPrice(medianPrice)
  document.getElementById("priceRange").textContent = `${formatPrice(minPrice)} - ${formatPrice(maxPrice)}`

  // Update property count badge
  document.getElementById("propertyCount").textContent = `${properties.length} properties`

  initializeMap(properties)

  // Render charts
  renderPropertyTypeChart(properties)
  renderPriceDistributionChart(prices)
  // Render property table
  renderPropertyTable(properties)
}

function initializeMap(properties) {
  // Filter properties with valid coordinates
  const propertiesWithCoords = properties.filter(
    (p) =>
      p.coordinates &&
      typeof p.coordinates.latitude === "number" &&
      typeof p.coordinates.longitude === "number" &&
      !isNaN(p.coordinates.latitude) &&
      !isNaN(p.coordinates.longitude),
  )

  if (propertiesWithCoords.length === 0) {
    document.getElementById("map").innerHTML =
      '<div class="p-4 text-center text-muted">No location data available for properties</div>'
    return
  }

  // Calculate center point
  const avgLat = propertiesWithCoords.reduce((sum, p) => sum + p.coordinates.latitude, 0) / propertiesWithCoords.length
  const avgLng = propertiesWithCoords.reduce((sum, p) => sum + p.coordinates.longitude, 0) / propertiesWithCoords.length

  // Initialize map if not already created
  if (!map) {
    map = L.map("map").setView([avgLat, avgLng], 14)

    // Add OpenStreetMap tiles
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map)

    // Create a layer group for markers
    markersLayer = L.layerGroup().addTo(map)
  } else {
    // Clear existing markers
    markersLayer.clearLayers()
    map.setView([avgLat, avgLng], 14)
  }

  // Add markers for each property
  propertiesWithCoords.forEach((property) => {
    const lat = property.coordinates.latitude
    const lng = property.coordinates.longitude

    // Create custom icon based on property type
    const iconColor =
      property.property_type === "House" ? "#0d6efd" : property.property_type === "Unit" ? "#198754" : "#ffc107"

    const customIcon = L.divIcon({
      className: "custom-marker",
      html: `<div style="background-color: ${iconColor}; width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 5px rgba(0,0,0,0.3);"></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    })

    // Create popup content
    const address = property.address ? `${property.address.street || "N/A"}` : "N/A"
    const type = property.property_type || "N/A"
    const bedrooms =
      property.attributes && typeof property.attributes.bedrooms === "number" ? property.attributes.bedrooms : "-"
    const bathrooms =
      property.attributes && typeof property.attributes.bathrooms === "number" ? property.attributes.bathrooms : "-"
    const price = formatPrice(property.price)

    const popupContent = `
            <div class="popup-address">${address}</div>
            <div class="popup-details"><strong>Type:</strong> ${type}</div>
            <div class="popup-details"><strong>Bedrooms:</strong> ${bedrooms} | <strong>Bathrooms:</strong> ${bathrooms}</div>
            <div class="popup-price">${price}</div>
        `

    // Add marker with popup
    const marker = L.marker([lat, lng], { icon: customIcon }).bindPopup(popupContent).addTo(markersLayer)
  })

  // Fit map to show all markers
  if (propertiesWithCoords.length > 1) {
    const bounds = L.latLngBounds(propertiesWithCoords.map((p) => [p.coordinates.latitude, p.coordinates.longitude]))
    map.fitBounds(bounds, { padding: [50, 50] })
  }
}

function calculateMedian(arr) {
  if (arr.length === 0) return 0
  const sorted = [...arr].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function formatPrice(price) {
  if (!price || price === 0) return "N/A"
  return "$" + price.toLocaleString("en-AU", { maximumFractionDigits: 0 })
}

function renderPropertyTypeChart(properties) {
  const typeCounts = {}
  properties.forEach((prop) => {
    const type = prop.property_type || "Unknown"
    typeCounts[type] = (typeCounts[type] || 0) + 1
  })

  const ctx = document.getElementById("propertyTypeChart")
  if (propertyTypeChart) {
    propertyTypeChart.destroy()
  }

  propertyTypeChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: Object.keys(typeCounts),
      datasets: [
        {
          data: Object.values(typeCounts),
          backgroundColor: ["#0d6efd", "#198754", "#ffc107", "#dc3545", "#6f42c1", "#fd7e14"],
          borderWidth: 2,
          borderColor: "#fff",
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            padding: 15,
            font: { size: 12 },
          },
        },
        tooltip: {
          callbacks: {
            label: (context) => {
              const label = context.label || ""
              const value = context.parsed || 0
              const total = context.dataset.data.reduce((a, b) => a + b, 0)
              const percentage = ((value / total) * 100).toFixed(1)
              return `${label}: ${value} (${percentage}%)`
            },
          },
        },
      },
    },
  })
}

function renderPriceDistributionChart(prices) {
  if (prices.length === 0) return

  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const range = max - min
  const bucketSize = range / 6 || 1 // avoid division by zero

  const buckets = Array(6).fill(0)
  const labels = []
  for (let i = 0; i < 6; i++) {
    const start = min + i * bucketSize
    const end = min + (i + 1) * bucketSize
    labels.push(`${formatPrice(start)}`)
    prices.forEach((price) => {
      if (price >= start && (i === 5 ? price <= end : price < end)) {
        buckets[i]++
      }
    })
  }

  const ctx = document.getElementById("priceDistributionChart")
  if (priceDistributionChart) {
    priceDistributionChart.destroy()
  }

  priceDistributionChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Number of Properties",
          data: buckets,
          backgroundColor: "rgba(13, 110, 253, 0.1)",
          borderColor: "#0d6efd",
          borderWidth: 3,
          fill: true,
          tension: 0.4,
          pointBackgroundColor: "#0d6efd",
          pointBorderColor: "#fff",
          pointBorderWidth: 2,
          pointRadius: 5,
          pointHoverRadius: 7,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => `Properties: ${context.parsed.y}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1 },
        },
      },
    },
  })
}

function renderPropertyTable(properties) {
  const tbody = document.getElementById("propertyTableBody")
  tbody.innerHTML = ""

  const sortedProperties = [...properties].sort((a, b) => (b.price || 0) - (a.price || 0))
  const displayProperties = sortedProperties.slice(0, 50)

  displayProperties.forEach((prop) => {
    const address = prop.address ? `${prop.address.street || "N/A"}` : "N/A"
    const type = prop.property_type || "N/A"
    const bedrooms = prop.attributes && typeof prop.attributes.bedrooms === "number" ? prop.attributes.bedrooms : "-"
    const bathrooms = prop.attributes && typeof prop.attributes.bathrooms === "number" ? prop.attributes.bathrooms : "-"
    const price = formatPrice(prop.price)
    const status = prop.status || "Available"

    const statusClass =
      status.toLowerCase() === "sold" ? "bg-danger" : status.toLowerCase() === "available" ? "bg-success" : "bg-warning"

    const row = document.createElement("tr")
    row.innerHTML = `
            <td>${address}</td>
            <td><span class="badge bg-secondary">${type}</span></td>
            <td><i class="bi bi-door-closed me-1"></i>${bedrooms}</td>
            <td><i class="bi bi-droplet me-1"></i>${bathrooms}</td>
            <td class="price-cell">${price}</td>
            <td><span class="badge ${statusClass} status-badge">${status}</span></td>
        `
    tbody.appendChild(row)
  })

  if (sortedProperties.length > 50) {
    const row = document.createElement("tr")
    row.innerHTML = `
            <td colspan="6" class="text-center text-muted">
                <i class="bi bi-info-circle me-2"></i>
                Showing first 50 of ${sortedProperties.length} properties
            </td>
        `
    tbody.appendChild(row)
  }
}
