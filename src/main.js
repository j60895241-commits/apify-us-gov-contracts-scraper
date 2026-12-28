/**
 * US Federal Contracts (SAM.gov) & Grants.gov Live Scraper
 * Apify Actor · MCP & Pay-Per-Event (PPE) Ready
 *
 * 特点：
 * - 直连美国联邦政府公开 JSON 接口（SAM.gov + Grants.gov），免无头浏览器、免昂贵代理 IP；
 * - 极低算力开销，最大化 80% 创作者净分成；
 * - 自动规范化输出字段（标书编号、标题、发标机构、截标日期、详情直链、正文摘要）。
 */

async function fetchSamOpportunities({ keyword = '', maxItems = 50, activeOnly = true }) {
  const results = [];
  const pageSize = Math.min(25, maxItems);
  const maxPages = Math.ceil(maxItems / pageSize);

  for (let page = 0; page < maxPages && results.length < maxItems; page++) {
    const params = new URLSearchParams({
      index: 'opp',
      page: String(page),
      sort: '-modifiedDate',
      size: String(pageSize),
      mode: 'search',
      is_active: activeOnly ? 'true' : 'false',
    });
    if (keyword.trim()) {
      params.set('q', keyword.trim());
      params.set('qMode', 'ALL');
    }

    const url = `https://sam.gov/api/prod/sgs/v1/search/?${params.toString()}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
        Referer: 'https://sam.gov/search/',
      },
    });
    if (!res.ok) break;
    const json = await res.json();
    const items = json?._embedded?.results || [];
    if (items.length === 0) break;

    for (const item of items) {
      if (results.length >= maxItems) break;
      const id = item._id || item.opportunityId || '';
      const rawDesc = Array.isArray(item.descriptions) && item.descriptions[0]?.content
        ? String(item.descriptions[0].content).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : '';

      const orgNames = Array.isArray(item.organizationHierarchy)
        ? item.organizationHierarchy.map((o) => o.name).filter(Boolean)
        : [];

      results.push({
        source: 'SAM.gov',
        opportunityType: item.type?.value || 'Contract Opportunity',
        opportunityId: id,
        solicitationNumber: item.solicitationNumber || null,
        title: item.title || '',
        agency: orgNames[0] || item.fullParentPathName || 'US Federal Agency',
        subAgency: orgNames.slice(1).join(' > ') || null,
        publishDate: item.publishDate || null,
        responseDeadline: item.responseDate || null,
        isActive: Boolean(item.isActive),
        setAside: item.typeOfSetAsideDescription || item.setAside || null,
        naicsCode: item.naics?.[0]?.code || null,
        summary: rawDesc.slice(0, 600),
        opportunityUrl: id ? `https://sam.gov/opp/${id}/view` : 'https://sam.gov/search/?index=opp',
        scrapedAt: new Date().toISOString(),
      });
    }
  }

  return results;
}

async function fetchGrantsOpportunities({ keyword = '', maxItems = 50, activeOnly = true }) {
  const body = {
    rows: Math.min(maxItems, 200),
    oppStatuses: activeOnly ? 'posted' : 'posted|forecasted',
    keyword: keyword.trim(),
    startRecordNum: 0,
  };

  const res = await fetch('https://api.grants.gov/v1/api/search2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; ApifyGovConScraper/1.0)',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) return [];
  const json = await res.json();
  const hits = json?.data?.oppHits || [];

  return hits.slice(0, maxItems).map((h) => ({
    source: 'Grants.gov',
    opportunityType: 'Federal Grant',
    opportunityId: String(h.id || ''),
    solicitationNumber: h.number || null,
    title: h.title || '',
    agency: h.agency || h.agencyCode || 'US Federal Agency',
    subAgency: h.agencyCode || null,
    publishDate: h.openDate || null,
    responseDeadline: h.closeDate || null,
    isActive: h.oppStatus === 'posted',
    setAside: null,
    naicsCode: null,
    summary: `Federal Grant (${h.number || 'N/A'}) from ${h.agency || 'US Government'}. CFDA: ${Array.isArray(h.cfdaList) ? h.cfdaList.join(', ') : 'N/A'}.`,
    opportunityUrl: h.id ? `https://www.grants.gov/search-results-detail/${h.id}` : 'https://www.grants.gov',
    scrapedAt: new Date().toISOString(),
  }));
}

async function run() {
  const isLocal = process.argv.includes('--local');
  if (isLocal) {
    const [sam, grants] = await Promise.all([
      fetchSamOpportunities({ keyword: 'cloud', maxItems: 3, activeOnly: true }),
      fetchGrantsOpportunities({ keyword: 'cloud', maxItems: 3, activeOnly: true }),
    ]);
    console.log(JSON.stringify({ samCount: sam.length, grantsCount: grants.length, sample: [...sam.slice(0, 2), ...grants.slice(0, 2)] }, null, 2));
    return;
  }

  const { Actor } = await import('apify');
  await Actor.init();

  const input = (await Actor.getInput()) || {};
  const sources = Array.isArray(input.sources) && input.sources.length > 0 ? input.sources : ['sam', 'grants'];
  const keyword = String(input.keyword || '');
  const maxItemsPerSource = Math.max(1, Math.min(Number(input.maxItemsPerSource) || 50, 500));
  const activeOnly = input.activeOnly !== false;

  const jobs = [];
  if (sources.includes('sam')) {
    jobs.push(fetchSamOpportunities({ keyword, maxItems: maxItemsPerSource, activeOnly }));
  }
  if (sources.includes('grants')) {
    jobs.push(fetchGrantsOpportunities({ keyword, maxItems: maxItemsPerSource, activeOnly }));
  }

  const batches = await Promise.all(jobs);
  const allItems = batches.flat();

  if (allItems.length > 0) {
    await Actor.pushData(allItems);
    if (typeof Actor.charge === 'function') {
      try {
        await Actor.charge({ eventName: 'opportunity-extracted', count: allItems.length });
      } catch {
        // 未开启 PPE 计费事件时静默跳过
      }
    }
  }

  await Actor.exit();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
