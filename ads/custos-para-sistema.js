/**
 * Google Ads Script — "Custos para o sistema da clínica" (Consumed Clínica de Olhos).
 * Onde instalar: Google Ads → Ferramentas → Ações em massa → Scripts → novo script. Frequência: diária (ex.: 7h).
 * O que faz: envia ao sistema da clínica o gasto, cliques e impressões dos últimos 30 dias, por dia × campanha
 * (e por cidade, quando o Google informar). Só LÊ o Google Ads: não muda nada nas campanhas.
 * O sistema cruza com os pacientes que chegaram pelo WhatsApp e mostra o custo por paciente no CRM.
 * ATENÇÃO: este arquivo fica num repositório público, então a chave NÃO fica aqui. Ao instalar, troque
 * COLE_A_CHAVE_AQUI pela chave que a aba "Site e Google Ads" passar.
 * Mantido pela aba "Site e Google Ads" (conta da clínica), 04/12/2026. v3: cidade = onde a pessoa estava (local físico), com o nome de cada lugar.
 */
var ENDERECO = 'https://ogflxjolbwrzayjtxvhj.supabase.co/functions/v1/ads-custos/COLE_A_CHAVE_AQUI';

function main() {
  var linhas = [];

  // 1) Total por dia e campanha
  var it = AdsApp.search(
    'SELECT segments.date, campaign.id, campaign.name, metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions ' +
    'FROM campaign WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0');
  while (it.hasNext()) {
    var r = it.next();
    linhas.push({
      dia: r.segments.date, campanha_id: String(r.campaign.id), campanha_nome: r.campaign.name, loc_id: '',
      cliques: Number(r.metrics.clicks || 0), impressoes: Number(r.metrics.impressions || 0),
      custo: Number(r.metrics.costMicros || 0) / 1e6, conversoes: Number(r.metrics.conversions || 0)
    });
  }
  var totais = linhas.length;

  // 2) Por cidade ONDE A PESSOA ESTAVA (não a cidade que ela pesquisou); se o Google não deixar, segue só com os totais
  try {
    var soma = {};
    var it2 = AdsApp.search(
      'SELECT segments.date, campaign.id, segments.geo_target_city, metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions ' +
      'FROM geographic_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0 ' +
      "AND geographic_view.location_type = 'LOCATION_OF_PRESENCE'");
    while (it2.hasNext()) {
      var g = it2.next();
      var loc = String((g.segments && g.segments.geoTargetCity) || '').replace(/\D/g, '');
      if (!loc) continue;
      var k = g.segments.date + '|' + g.campaign.id + '|' + loc;
      if (!soma[k]) soma[k] = { dia: g.segments.date, campanha_id: String(g.campaign.id), loc_id: loc, cliques: 0, impressoes: 0, custo: 0, conversoes: 0 };
      soma[k].cliques += Number(g.metrics.clicks || 0);
      soma[k].impressoes += Number(g.metrics.impressions || 0);
      soma[k].custo += Number(g.metrics.costMicros || 0) / 1e6;
      soma[k].conversoes += Number(g.metrics.conversions || 0);
    }
    var nomes = nomesDosLugares(Object.keys(soma).map(function (k) { return soma[k].loc_id; }));
    for (var c in soma) { soma[c].loc_nome = nomes[soma[c].loc_id] || ''; linhas.push(soma[c]); }
  } catch (e) {
    Logger.log('Cidades não disponíveis: ' + e);
  }

  var resp = UrlFetchApp.fetch(ENDERECO, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ linhas: linhas }), muteHttpExceptions: true
  });
  Logger.log('Enviadas ' + linhas.length + ' linhas (' + totais + ' totais de campanha). Resposta do sistema: ' +
             resp.getResponseCode() + ' ' + resp.getContentText());
}

// Nome de cada lugar (cidade ou bairro). Bairro sai como "Bairro (Cidade)".
function nomesDosLugares(ids) {
  var unicos = {}, lista = [], nomes = {};
  ids.forEach(function (i) { if (i && !unicos[i]) { unicos[i] = 1; lista.push(i); } });
  for (var p = 0; p < lista.length; p += 200) {
    try {
      var it = AdsApp.search('SELECT geo_target_constant.id, geo_target_constant.name, geo_target_constant.canonical_name, ' +
        'geo_target_constant.target_type FROM geo_target_constant WHERE geo_target_constant.id IN (' + lista.slice(p, p + 200).join(',') + ')');
      while (it.hasNext()) {
        var g = it.next().geoTargetConstant;
        var partes = String(g.canonicalName || '').split(',');
        var tipo = String(g.targetType || '');
        nomes[String(g.id)] = (tipo === 'City' || partes.length < 2) ? g.name : g.name + ' (' + partes[1] + ')';
      }
    } catch (e) {
      Logger.log('Nomes dos lugares não disponíveis: ' + e);
    }
  }
  return nomes;
}
