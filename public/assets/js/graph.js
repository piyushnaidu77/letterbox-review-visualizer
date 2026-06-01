const CONFIG = {
  nodeRadius: {
    Movie: 28,
    User: 22,
    Review: 18,
    List: 24,
    default: 20
  },
  colors: {
    Movie: '#e94560',
    User: '#0f3460',
    Review: '#16c79a',
    List: '#f9a825',
    default: '#6c757d'
  },
  simulation: {
    linkDistance: 120,
    chargeStrength: -400,
    collideRadius: 50
  }
};

const elements = {
  svg: null,
  queryInput: document.querySelector('#cypher-query'),
  queryBtn: document.querySelector('#query-btn'),
  clearBtn: document.querySelector('#clear-btn'),
  presetQueries: document.querySelector('#preset-queries'),
  loading: document.querySelector('#loading'),
  errorMessage: document.querySelector('#error-message'),
  infoPanel: document.querySelector('#info-panel'),
  panelContent: document.querySelector('#panel-content'),
  closePanel: document.querySelector('#close-panel'),
  tooltip: document.querySelector('#tooltip'),
  statsPanel: document.querySelector('#stats-panel'),
  statsContent: document.querySelector('#stats-content')
};

let currentSimulation = null;
let currentZoom = null;

document.addEventListener('DOMContentLoaded', () => {
  elements.svg = d3.select('#graph-svg');
  elements.queryBtn.addEventListener('click', executeQuery);
  elements.clearBtn.addEventListener('click', clearGraph);
  elements.presetQueries.addEventListener('change', (e) => {
    if (e.target.value) {
      elements.queryInput.value = e.target.value;
      executeQuery();
    }
  });
  elements.queryInput.addEventListener('keyup', (e) => {
    if (e.key === 'Enter') {
      executeQuery();
    }
  });
  elements.closePanel.addEventListener('click', () => {
    elements.infoPanel.classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!elements.infoPanel.contains(e.target) && 
        !e.target.closest('circle') && 
        !elements.infoPanel.classList.contains('hidden')) {
      // Don't close immediately to allow node clicks
    }
  });
});


async function executeQuery() {
  const query = elements.queryInput.value.trim();
  
  if (!query) {
    showError('Please enter a Cypher query or select a preset.');
    return;
  }
  
  showLoading(true);
  hideError();
  
  try {
    const response = await fetch(`/graph?cypher=${encodeURIComponent(query)}`);
    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error);
    }
    
    if (data.nodes.length === 0) {
      showError('No results found. Try a different query.');
      showLoading(false);
      return;
    }
    
    renderGraph(data);
    updateStats(data);
    showLoading(false);
    
  } catch (error) {
    console.error('Query error:', error);
    showError(`Error: ${error.message}`);
    showLoading(false);
  }
}

function renderGraph(data) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  
  // Clear previous graph
  elements.svg.selectAll('*').remove();
  
  // Stop previous simulation
  if (currentSimulation) {
    currentSimulation.stop();
  }
  const container = elements.svg.append('g').attr('class', 'graph-container');
  currentZoom = d3.zoom()
    .scaleExtent([0.1, 4])
    .on('zoom', (event) => {
      container.attr('transform', event.transform);
    });
  
  elements.svg.call(currentZoom);
  elements.svg.append('defs').selectAll('marker')
    .data(['arrow'])
    .join('marker')
    .attr('id', d => d)
    .attr('viewBox', '0 -5 10 10')
    .attr('refX', 25)
    .attr('refY', 0)
    .attr('markerWidth', 6)
    .attr('markerHeight', 6)
    .attr('orient', 'auto')
    .append('path')
    .attr('fill', '#999')
    .attr('d', 'M0,-5L10,0L0,5');

  currentSimulation = d3.forceSimulation(data.nodes)
    .force('link', d3.forceLink(data.links)
      .id(d => d.id)
      .distance(CONFIG.simulation.linkDistance))
    .force('charge', d3.forceManyBody()
      .strength(CONFIG.simulation.chargeStrength))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collide', d3.forceCollide()
      .radius(CONFIG.simulation.collideRadius));

  const links = container.append('g')
    .attr('class', 'links')
    .selectAll('g')
    .data(data.links)
    .join('g')
    .attr('class', 'link-group');

  const linkLines = links.append('line')
    .attr('class', 'link')
    .attr('stroke-width', d => d.properties?.rating ? Math.max(1, d.properties.rating) : 2)
    .attr('marker-end', 'url(#arrow)');

  const linkLabels = links.append('text')
    .attr('class', 'link-label')
    .text(d => formatRelType(d.type))
    .attr('text-anchor', 'middle');

  const nodes = container.append('g')
    .attr('class', 'nodes')
    .selectAll('g')
    .data(data.nodes)
    .join('g')
    .attr('class', 'node-group')
    .call(drag(currentSimulation));

  nodes.append('circle')
    .attr('r', d => getNodeRadius(d))
    .attr('fill', d => getNodeColor(d))
    .attr('class', d => `node ${d.label}`)
    .on('mouseover', showTooltip)
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip)
    .on('click', showNodeDetails);

  nodes.append('text')
    .attr('class', 'node-icon')
    .attr('text-anchor', 'middle')
    .attr('dy', '0.35em')
    .text(d => getNodeIcon(d));

  nodes.append('text')
    .attr('class', 'node-label')
    .attr('dy', d => getNodeRadius(d) + 15)
    .attr('text-anchor', 'middle')
    .text(d => getNodeLabel(d));

  currentSimulation.on('tick', () => {
    linkLines
      .attr('x1', d => d.source.x)
      .attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x)
      .attr('y2', d => d.target.y);
    
    linkLabels
      .attr('x', d => (d.source.x + d.target.x) / 2)
      .attr('y', d => (d.source.y + d.target.y) / 2);
    
    nodes.attr('transform', d => `translate(${d.x},${d.y})`);
  });
  
  // Initial zoom to fit
  setTimeout(() => {
    zoomToFit(container, width, height);
  }, 500);
}

function getNodeRadius(node) {
  return CONFIG.nodeRadius[node.label] || CONFIG.nodeRadius.default;
}

function getNodeColor(node) {
  return CONFIG.colors[node.label] || CONFIG.colors.default;
}

function getNodeIcon(node) {
  const icons = {
    Movie: '🎬',
    User: '👤',
    Review: '⭐',
    List: '📋'
  };
  return icons[node.label] || '●';
}

function getNodeLabel(node) {
  const props = node.properties;
  
  if (node.label === 'Movie') {
    return truncate(props.title || props.movieid || 'Movie', 15);
  }
  if (node.label === 'User') {
    return truncate(props.name || props.username || 'User', 12);
  }
  if (node.label === 'Review') {
    return `Review ${props.rating ? `(${props.rating}★)` : ''}`;
  }
  if (node.label === 'List') {
    return truncate(props.title || 'List', 15);
  }
  
  return truncate(props.name || props.title || node.label, 15);
}

function formatRelType(type) {
  return type.toLowerCase().replace(/_/g, ' ');
}

function truncate(str, maxLen) {
  if (!str) return '';
  return str.length > maxLen ? str.substring(0, maxLen) + '...' : str;
}

function zoomToFit(container, width, height) {
  const bounds = container.node().getBBox();
  const fullWidth = bounds.width;
  const fullHeight = bounds.height;
  const midX = bounds.x + fullWidth / 2;
  const midY = bounds.y + fullHeight / 2;
  
  if (fullWidth === 0 || fullHeight === 0) return;
  
  const scale = 0.85 / Math.max(fullWidth / width, fullHeight / height);
  const translate = [width / 2 - scale * midX, height / 2 - scale * midY];
  
  elements.svg.transition()
    .duration(500)
    .call(currentZoom.transform, d3.zoomIdentity
      .translate(translate[0], translate[1])
      .scale(scale));
}

function drag(simulation) {
  return d3.drag()
    .on('start', (event, d) => {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    })
    .on('drag', (event, d) => {
      d.fx = event.x;
      d.fy = event.y;
    })
    .on('end', (event, d) => {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    });
}

function showTooltip(event, d) {
  const props = d.properties;
  let content = `<strong>${d.label}</strong><br>`;
  
  if (d.label === 'Movie') {
    content += `Title: ${props.title || 'N/A'}<br>`;
    content += `Year: ${props.releaseDate || 'N/A'}<br>`;
    if (props.director) content += `Director: ${props.director}<br>`;
    if (props.genre) content += `Genre: ${props.genre}<br>`;

    if (props.avgRating) content += `Avg Rating: ${props.avgRating}★<br>`;
    if (props.sharedLists) content += `Shared Lists: ${props.sharedLists}<br>`;
    if (props.cringeCount) content += `Cringe Reviews: ${props.cringeCount}<br>`;
    if (props.fans) content += `Fans: ${props.fans}<br>`;
    if (props.movieCount) content += `Movie Count: ${props.movieCount}<br>`;
  } else if (d.label === 'User') {
    content += `Username: ${props.username || 'N/A'}<br>`;
    if (props.name) content += `Name: ${props.name}<br>`;
  } else if (d.label === 'Review') {
    if (props.rating) content += `Rating: ${props.rating}★<br>`;
    if (props.date) content += `Date: ${props.date}<br>`;
    if (props.review) content += `Review: ${truncate(props.review, 50)}<br>`;
  } else if (d.label === 'List') {
    content += `Title: ${props.title || 'N/A'}<br>`;
    content += `ID: ${props.listid || 'N/A'}<br>`;
  }
  
  content += '<em>Click for details</em>';
  
  elements.tooltip.innerHTML = content;
  elements.tooltip.classList.remove('hidden');
  moveTooltip(event);
}

function moveTooltip(event) {
  elements.tooltip.style.left = (event.pageX + 15) + 'px';
  elements.tooltip.style.top = (event.pageY + 15) + 'px';
}

function hideTooltip() {
  elements.tooltip.classList.add('hidden');
}

function showNodeDetails(event, d) {
  const props = d.properties;
  let content = '';
  
  if (d.label === 'Movie') {
    content = `
      <div class="panel-header movie">
        <h3>🎬 ${props.title || 'Unknown Movie'}</h3>
      </div>
      <div class="panel-body">
        ${props.movieid ? `<div class="detail-row"><strong>Movie ID:</strong> ${props.movieid}</div>` : ''}
        ${props.releaseDate ? `<div class="detail-row"><strong>Release Year:</strong> ${props.releaseDate}</div>` : ''}
        ${props.director ? `<div class="detail-row"><strong>Director:</strong> ${props.director}</div>` : ''}
        ${props.runtime ? `<div class="detail-row"><strong>Runtime:</strong> ${props.runtime} min</div>` : ''}
        ${props.genre ? `<div class="detail-row"><strong>Genre:</strong> ${props.genre}</div>` : ''}
        ${props.studio ? `<div class="detail-row"><strong>Studio:</strong> ${props.studio}</div>` : ''}
        ${props.avgRating ? `<div class="detail-row avg-rating"><strong>Avg User Rating:</strong> ${props.avgRating.toFixed(2)} / 5</div>` : ''}
        ${props.sharedLists ? `<div class="detail-row avg-rating"><strong>Shared Lists:</strong> ${props.sharedLists}</div>` : ''}
        ${props.cringeCount ? `<div class="detail-row avg-rating"><strong>Cringe Reviews:</strong> ${props.cringeCount}</div>` : ''}
        ${props.fans ? `<div class="detail-row avg-rating"><strong>Fans:</strong> ${props.fans}</div>` : ''}
        ${props.movieCount ? `<div class="detail-row avg-rating"><strong>Director Movie Count:</strong> ${props.movieCount}</div>` : ''}
        ${props.plot ? `<div class="detail-row"><strong>Plot:</strong><br><p class="plot-text">${props.plot}</p></div>` : ''}
        ${props.poster ? `<div class="poster-container"><img src="${props.poster}" alt="Movie Poster" class="movie-poster" onerror="this.style.display='none'"></div>` : ''}
      </div>
    `;
  } else if (d.label === 'User') {
    content = `
      <div class="panel-header user">
        <h3>👤 ${props.name || props.username || 'Unknown User'}</h3>
      </div>
      <div class="panel-body">
        ${props.username ? `<div class="detail-row"><strong>Username:</strong> ${props.username}</div>` : ''}
        ${props.name ? `<div class="detail-row"><strong>Display Name:</strong> ${props.name}</div>` : ''}
      </div>
    `;
  } else if (d.label === 'Review') {
    content = `
      <div class="panel-header review">
        <h3>⭐ Review ${props.rating ? `(${props.rating}/5)` : ''}</h3>
      </div>
      <div class="panel-body">
        ${props.username ? `<div class="detail-row"><strong>Reviewer:</strong> ${props.username}</div>` : ''}
        ${props.date ? `<div class="detail-row"><strong>Date:</strong> ${props.date}</div>` : ''}
        ${props.rating ? `<div class="detail-row"><strong>Rating:</strong> ${'★'.repeat(Math.floor(props.rating))}${props.rating % 1 >= 0.5 ? '½' : ''}</div>` : ''}
        ${props.review ? `<div class="detail-row"><strong>Review:</strong><br><p class="review-text">${props.review}</p></div>` : '<div class="detail-row"><em>No review text</em></div>'}
      </div>
    `;
  } else if (d.label === 'List') {
    content = `
      <div class="panel-header list">
        <h3>📋 ${props.title || 'Unknown List'}</h3>
      </div>
      <div class="panel-body">
        ${props.listid ? `<div class="detail-row"><strong>List ID:</strong> ${props.listid}</div>` : ''}
      </div>
    `;
  } else {
    content = `
      <div class="panel-header">
        <h3>${d.label}</h3>
      </div>
      <div class="panel-body">
        ${Object.entries(props).map(([key, value]) => 
          `<div class="detail-row"><strong>${key}:</strong> ${value}</div>`
        ).join('')}
      </div>
    `;
  }
  
  elements.panelContent.innerHTML = content;
  elements.infoPanel.classList.remove('hidden');
}

function updateStats(data) {
  const nodeTypes = {};
  const relTypes = {};
  
  data.nodes.forEach(node => {
    nodeTypes[node.label] = (nodeTypes[node.label] || 0) + 1;
  });
  
  data.links.forEach(link => {
    relTypes[link.type] = (relTypes[link.type] || 0) + 1;
  });
  
  let statsHtml = `
    <div class="stat-item">
      <i class="fas fa-circle"></i> <strong>Nodes:</strong> ${data.nodes.length}
    </div>
    <div class="stat-item">
      <i class="fas fa-arrow-right"></i> <strong>Relationships:</strong> ${data.links.length}
    </div>
    <hr>
    <div class="stat-subtitle">Node Types:</div>
  `;
  
  Object.entries(nodeTypes).forEach(([type, count]) => {
    const color = CONFIG.colors[type] || CONFIG.colors.default;
    statsHtml += `<div class="stat-type"><span class="stat-color" style="background:${color}"></span>${type}: ${count}</div>`;
  });
  
  if (Object.keys(relTypes).length > 0) {
    statsHtml += `<hr><div class="stat-subtitle">Relationship Types:</div>`;
    Object.entries(relTypes).forEach(([type, count]) => {
      statsHtml += `<div class="stat-type">${formatRelType(type)}: ${count}</div>`;
    });
  }
  
  elements.statsContent.innerHTML = statsHtml;
  elements.statsPanel.classList.remove('hidden');
}

function showLoading(show) {
  if (show) {
    elements.loading.classList.remove('hidden');
  } else {
    elements.loading.classList.add('hidden');
  }
}

function showError(message) {
  elements.errorMessage.textContent = message;
  elements.errorMessage.classList.remove('hidden');
}

function hideError() {
  elements.errorMessage.classList.add('hidden');
}

function clearGraph() {
  elements.svg.selectAll('*').remove();
  elements.infoPanel.classList.add('hidden');
  elements.statsPanel.classList.add('hidden');
  elements.queryInput.value = '';
  elements.presetQueries.value = '';
  hideError();
  
  if (currentSimulation) {
    currentSimulation.stop();
    currentSimulation = null;
  }
}