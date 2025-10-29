let propertyTypeChart = null;
let priceDistributionChart = null;

// Load data on page load
document.addEventListener('DOMContentLoaded', function() {
    loadSuburbData();
    
    // Allow Enter key to trigger search
    document.getElementById('suburbInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            loadSuburbData();
        }
    });
});

async function loadSuburbData() {
    const suburbInput = document.getElementById('suburbInput').value.trim();
    
    if (!suburbInput) {
        showError('Please enter a suburb name');
        return;
    }
    
    // Show loading, hide content and errors
    document.getElementById('loadingSpinner').classList.remove('d-none');
    document.getElementById('dashboardContent').classList.add('d-none');
    document.getElementById('errorAlert').classList.add('d-none');
    
    try {
        const response = await fetch(`https://www.microburbs.com.au/report_generator/api/suburb/properties?suburb=${encodeURIComponent(suburbInput)}`, {
            method: "GET",
            headers: {
                "Authorization": "Bearer test",
                "Content-Type": "application/json"
            }
        });
        
        if (!response.ok) {
            throw new Error(`API returned status ${response.status}`);
        }
        
        const data = await response.json();
        
        // Hide loading
        document.getElementById('loadingSpinner').classList.add('d-none');
        
        // Process and display data
        displayDashboard(data, suburbInput);
        
    } catch (error) {
        console.error("Error:", error);
        document.getElementById('loadingSpinner').classList.add('d-none');
        showError(`Failed to load data for "${suburbInput}". Please check the suburb name and try again.`);
    }
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    document.getElementById('errorAlert').classList.remove('d-none');
}

function displayDashboard(data, suburbName) {
    // Show dashboard
    document.getElementById('dashboardContent').classList.remove('d-none');
    
    // Update suburb name
    document.getElementById('suburbName').textContent = suburbName;
    document.getElementById('lastUpdated').textContent = `Last updated: ${new Date().toLocaleDateString('en-AU', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    })}`;
    
    // Process properties data
    const properties = data.properties || [];
    
    if (properties.length === 0) {
        showError('No property data available for this suburb');
        return;
    }
    
    // Calculate metrics
    const prices = properties.map(p => p.price).filter(p => p && p > 0);
    const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
    const medianPrice = calculateMedian(prices);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    
    // Update metric cards
    document.getElementById('totalProperties').textContent = properties.length.toLocaleString();
    document.getElementById('avgPrice').textContent = formatPrice(avgPrice);
    document.getElementById('medianPrice').textContent = formatPrice(medianPrice);
    document.getElementById('priceRange').textContent = `${formatPrice(minPrice)} - ${formatPrice(maxPrice)}`;
    
    // Update property count badge
    document.getElementById('propertyCount').textContent = `${properties.length} properties`;
    
    // Render charts
    renderPropertyTypeChart(properties);
    renderPriceDistributionChart(prices);
    
    // Render property table
    renderPropertyTable(properties);
}

function calculateMedian(arr) {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function formatPrice(price) {
    if (!price || price === 0) return 'N/A';
    return '$' + price.toLocaleString('en-AU', { maximumFractionDigits: 0 });
}

function renderPropertyTypeChart(properties) {
    const typeCounts = {};
    properties.forEach(prop => {
        const type = prop.property_type || 'Unknown';
        typeCounts[type] = (typeCounts[type] || 0) + 1;
    });
    
    const ctx = document.getElementById('propertyTypeChart');
    
    // Destroy existing chart
    if (propertyTypeChart) {
        propertyTypeChart.destroy();
    }
    
    propertyTypeChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(typeCounts),
            datasets: [{
                data: Object.values(typeCounts),
                backgroundColor: [
                    '#0d6efd',
                    '#198754',
                    '#ffc107',
                    '#dc3545',
                    '#6f42c1',
                    '#fd7e14'
                ],
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        padding: 15,
                        font: {
                            size: 12
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${label}: ${value} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
}

function renderPriceDistributionChart(prices) {
    if (prices.length === 0) return;
    
    // Create price ranges
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min;
    const bucketSize = range / 6;
    
    const buckets = Array(6).fill(0);
    const labels = [];
    
    for (let i = 0; i < 6; i++) {
        const start = min + (i * bucketSize);
        const end = min + ((i + 1) * bucketSize);
        labels.push(`${formatPrice(start)}`);
        
        prices.forEach(price => {
            if (price >= start && (i === 5 ? price <= end : price < end)) {
                buckets[i]++;
            }
        });
    }
    
    const ctx = document.getElementById('priceDistributionChart');
    
    // Destroy existing chart
    if (priceDistributionChart) {
        priceDistributionChart.destroy();
    }
    
    priceDistributionChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Number of Properties',
                data: buckets,
                backgroundColor: '#0d6efd',
                borderColor: '#0a58ca',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `Properties: ${context.parsed.y}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

function renderPropertyTable(properties) {
    const tbody = document.getElementById('propertyTableBody');
    tbody.innerHTML = '';
    
    // Sort by price descending
    const sortedProperties = [...properties].sort((a, b) => (b.price || 0) - (a.price || 0));
    
    // Limit to first 50 properties for performance
    const displayProperties = sortedProperties.slice(0, 50);
    
    displayProperties.forEach(prop => {
        const row = document.createElement('tr');
        
        const address = prop.address || 'N/A';
        const type = prop.property_type || 'N/A';
        const bedrooms = prop.bedrooms || '-';
        const bathrooms = prop.bathrooms || '-';
        const price = formatPrice(prop.price);
        const status = prop.status || 'Available';
        
        const statusClass = status.toLowerCase() === 'sold' ? 'bg-danger' : 
                           status.toLowerCase() === 'available' ? 'bg-success' : 'bg-warning';
        
        row.innerHTML = `
            <td>${address}</td>
            <td><span class="badge bg-secondary">${type}</span></td>
            <td><i class="bi bi-door-closed me-1"></i>${bedrooms}</td>
            <td><i class="bi bi-droplet me-1"></i>${bathrooms}</td>
            <td class="price-cell">${price}</td>
            <td><span class="badge ${statusClass} status-badge">${status}</span></td>
        `;
        
        tbody.appendChild(row);
    });
    
    if (sortedProperties.length > 50) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td colspan="6" class="text-center text-muted">
                <i class="bi bi-info-circle me-2"></i>
                Showing first 50 of ${sortedProperties.length} properties
            </td>
        `;
        tbody.appendChild(row);
    }
}