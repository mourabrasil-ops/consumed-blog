/**
 * Google Ads Script — "Custos para o sistema da clínica" (Consumed Clínica de Olhos).
 * Onde instalar: Google Ads → Ferramentas → Ações em massa → Scripts → novo script. Frequência: diária (ex.: 7h).
 * O que faz: envia ao sistema da clínica o gasto, cliques e impressões dos últimos 30 dias, por dia × campanha
 * e por cidade ONDE A PESSOA ESTAVA (o mesmo do relatório "Local do usuário" do Google Ads).
 * Só LÊ o Google Ads: não muda nada nas campanhas.
 * ATENÇÃO: este arquivo fica num repositório público, então a chave NÃO fica aqui. Ao instalar, troque
 * COLE_A_CHAVE_AQUI (na linha do ENDERECO) pela chave que a aba "Site e Google Ads" passar.
 * Mantido pela aba "Site e Google Ads" (conta da clínica).
 * v4 (04/12/2026): cidade pelo "Local do usuário" (user_location_view); se o Google não aceitar, usa o jeito da v3
 * (geographic_view, local físico). O que não tiver cidade vai para "Sem cidade identificada", para a soma bater com o total.
 */
var ENDERECO = 'https://ogflxjolbwrzayjtxvhj.supabase.co/functions/v1/ads-custos/COLE_A_CHAVE_AQUI';
var SEM_CIDADE = '0'; // código usado no sistema para "Sem cidade identificada"

function main() {
  var linhas = [];
  var totais = {}; // dia|campanha → linha do total

  // 1) Total por dia e campanha
  var it = AdsApp.search(
    'SELECT segments.date, campaign.id, campaign.name, metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions ' +
    'FROM campaign WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0');
  while (it.hasNext()) {
    var r = it.next();
    var t = {
      dia: r.segments.date, campanha_id: String(r.campaign.id), campanha_nome: r.campaign.name, loc_id: '',
      cliques: Number(r.metrics.clicks || 0), impressoes: Number(r.metrics.impressions || 0),
      custo: Number(r.metrics.costMicros || 0) / 1e6, conversoes: Number(r.metrics.conversions || 0)
    };
    totais[t.dia + '|' + t.campanha_id] = t;
    linhas.push(t);
  }

  // 2) Por cidade: primeiro "Local do usuário"; se falhar ou vier vazio, o jeito da v3
  var fonte = 'user_location_view';
  var soma = porCidade('SELECT segments.date, campaign.id, segments.geo_target_city, metrics.clicks, metrics.impressions, ' +
    'metrics.cost_micros, metrics.conversions FROM user_location_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0');
  if (!soma) {
    fonte = 'geographic_view (presença)';
    soma = porCidade('SELECT segments.date, campaign.id, segments.geo_target_city, metrics.clicks, metrics.impressions, ' +
      'metrics.cost_micros, metrics.conversions FROM geographic_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0 ' +
      "AND geographic_view.location_type = 'LOCATION_OF_PRESENCE'");
  }

  var comCidade = 0;
  if (soma) {
    var nomes = nomesDosLugares(Object.keys(soma).map(function (k) { return soma[k].loc_id; }));
    // quanto de cada dia × campanha ficou com cidade
    var usado = {};
    for (var c in soma) {
      var s = soma[c];
      s.loc_nome = nomes[s.loc_id] || '';
      linhas.push(s);
      comCidade += s.custo;
      var kk = s.dia + '|' + s.campanha_id;
      if (!usado[kk]) usado[kk] = { cliques: 0, impressoes: 0, custo: 0, conversoes: 0 };
      usado[kk].cliques += s.cliques; usado[kk].impressoes += s.impressoes;
      usado[kk].custo += s.custo; usado[kk].conversoes += s.conversoes;
    }
    // o resto de cada dia × campanha vai para "Sem cidade identificada"
    for (var k in totais) {
      var tt = totais[k], u = usado[k] || { cliques: 0, impressoes: 0, custo: 0, conversoes: 0 };
      var resto = {
        dia: tt.dia, campanha_id: tt.campanha_id, loc_id: SEM_CIDADE, loc_nome: 'Sem cidade identificada',
        cliques: Math.max(0, tt.cliques - u.cliques), impressoes: Math.max(0, tt.impressoes - u.impressoes),
        custo: Math.max(0, Math.round((tt.custo - u.custo) * 100) / 100), conversoes: Math.max(0, tt.conversoes - u.conversoes)
      };
      if (resto.custo > 0.009 || resto.cliques > 0) linhas.push(resto);
    }
  } else {
    Logger.log('Cidades não disponíveis nas duas formas; enviando só os totais.');
  }

  var gastoTotal = 0;
  for (var k2 in totais) gastoTotal += totais[k2].custo;
  var resp = UrlFetchApp.fetch(ENDERECO, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ linhas: linhas }), muteHttpExceptions: true
  });
  Logger.log('Fonte das cidades: ' + fonte + '. Gasto total 30 dias: R$ ' + gastoTotal.toFixed(2) +
             '; com cidade identificada: R$ ' + comCidade.toFixed(2) + ' (' + (gastoTotal ? Math.round(comCidade / gastoTotal * 100) : 0) + '%).');
  Logger.log('Enviadas ' + linhas.length + ' linhas (' + Object.keys(totais).length + ' totais de campanha). Resposta do sistema: ' +
             resp.getResponseCode() + ' ' + resp.getContentText());
}

// Soma por dia × campanha × cidade. Devolve null se o Google recusar a consulta ou não houver nenhuma linha com cidade.
function porCidade(consulta) {
  try {
    var soma = {}, achou = false;
    var it = AdsApp.search(consulta);
    while (it.hasNext()) {
      var g = it.next();
      var loc = String((g.segments && g.segments.geoTargetCity) || '').replace(/\D/g, '');
      if (!loc) continue;
      achou = true;
      var k = g.segments.date + '|' + g.campaign.id + '|' + loc;
      if (!soma[k]) soma[k] = { dia: g.segments.date, campanha_id: String(g.campaign.id), loc_id: loc, cliques: 0, impressoes: 0, custo: 0, conversoes: 0 };
      soma[k].cliques += Number(g.metrics.clicks || 0);
      soma[k].impressoes += Number(g.metrics.impressions || 0);
      soma[k].custo += Number(g.metrics.costMicros || 0) / 1e6;
      soma[k].conversoes += Number(g.metrics.conversions || 0);
    }
    return achou ? soma : null;
  } catch (e) {
    Logger.log('Consulta de cidades recusada (' + consulta.split(' FROM ')[1].split(' ')[0] + '): ' + e);
    return null;
  }
}

// Nome de cada lugar (cidade ou bairro). Bairro sai como "Bairro (Cidade)".
function nomesDosLugares(ids) {
  var unicos = {}, lista = [], nomes = {};
  ids.forEach(function (i) { if (i && i !== SEM_CIDADE && !unicos[i]) { unicos[i] = 1; lista.push(i); } });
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
