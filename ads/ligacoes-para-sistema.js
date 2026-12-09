/**
 * Google Ads Script — "Ligações para o sistema da clínica" (Consumed Clínica de Olhos).
 * Onde instalar: Google Ads → Ferramentas → Ações em massa → Scripts → novo script. Frequência: DE HORA EM HORA.
 * O que faz: envia ao sistema da clínica cada LIGAÇÃO vinda do anúncio dos últimos 7 dias (relatório "Detalhes da chamada"):
 * campanha, hora de início e fim, duração, se foi atendida ou perdida e o DDD. O Google não informa o número de quem ligou.
 * Só LÊ o Google Ads: não muda nada nas campanhas. Reenviar a mesma ligação não duplica (o sistema atualiza pelo código dela).
 * ATENÇÃO: este arquivo fica num repositório público, então a chave NÃO fica aqui. Ao instalar, troque
 * COLE_A_CHAVE_AQUI (na linha do ENDERECO) pela MESMA chave do script "Custos para o sistema da clínica".
 * Mantido pela aba "Site e Google Ads" (conta da clínica). v1 (09/12/2026).
 */
var ENDERECO = 'https://ogflxjolbwrzayjtxvhj.supabase.co/functions/v1/ads-custos/COLE_A_CHAVE_AQUI';
var DIAS = 7;

function main() {
  var fuso = AdsApp.currentAccount().getTimeZone();
  var desde = Utilities.formatDate(new Date(Date.now() - DIAS * 86400000), fuso, 'yyyy-MM-dd') + ' 00:00:00';
  var ligacoes = [];
  var it = AdsApp.search(
    'SELECT call_view.resource_name, call_view.start_call_date_time, call_view.end_call_date_time, ' +
    'call_view.call_duration_seconds, call_view.call_status, call_view.type, call_view.call_tracking_display_location, ' +
    'call_view.caller_area_code, campaign.id, ad_group.id ' +
    "FROM call_view WHERE call_view.start_call_date_time >= '" + desde + "'");
  while (it.hasNext()) {
    var r = it.next(), c = r.callView || {};
    ligacoes.push({
      id: String(c.resourceName || ''),
      campanha_id: String((r.campaign && r.campaign.id) || ''),
      grupo_id: String((r.adGroup && r.adGroup.id) || ''),
      inicio: String(c.startCallDateTime || ''),
      fim: String(c.endCallDateTime || ''),
      duracao_s: Number(c.callDurationSeconds || 0),
      situacao: String(c.callStatus || ''),
      tipo: String(c.type || ''),
      origem: String(c.callTrackingDisplayLocation || ''),
      ddd: String(c.callerAreaCode || '')
    });
  }
  var resp = UrlFetchApp.fetch(ENDERECO, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ ligacoes: ligacoes }), muteHttpExceptions: true
  });
  Logger.log('Ligações desde ' + desde + ': ' + ligacoes.length + '. Resposta do sistema: ' +
             resp.getResponseCode() + ' ' + resp.getContentText());
}
