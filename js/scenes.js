// Ceninhas animadas de quando alguém cai numa casa que cobra. A chave é o ícone da casa (js/data.js).
// Em "fala", {n} vira o nome de quem caiu (ou "Tu", na tela dele).
const K = '#1b1420';
const an = (name, dur, delay = 0, count = 1) => `style="animation:${name} ${dur}s ${delay}s ${count === 1 ? 'ease-in-out both' : `ease-in-out ${count}`}"`;
const g = (x, y, inner, anim = '') => `<g transform="translate(${x} ${y})"><g ${anim}>${inner}</g></g>`;
const bg = (sky, floor, y = 250) => `<path stroke="none" fill="${sky}" d="M0 0h640v320H0z"/><path stroke="none" fill="${floor}" d="M0 ${y}h640v${320 - y}H0z"/>`;
const arm = (c, d) => `<path stroke-width="17" d="${d}"/><path stroke="${c}" stroke-width="10" d="${d}"/>`;
const face = (skin, y = -114, r = 26) => `<circle cy="${y}" r="${r}" fill="${skin}"/><path stroke-width="5" d="M-9 ${y - 3}v3M9 ${y - 3}v3"/><path d="M-8 ${y + 11}q8 7 16 0"/>`;
const man = (skin, shirt, pants, head = '', arms = '') => `<path fill="${pants}" d="M-20 0v-42h40V0H6v-26H-6V0z"/><path fill="${shirt}" d="M-26-36v-42q0-14 14-14h24q14 0 14 14v42z"/>${arms}${face(skin)}${head}`;
const coin = '<circle r="13" fill="#ffc53d"/><path stroke-width="3" d="M0-6V6"/>';
const heart = (c = '#ff3f6d') => `<path fill="${c}" d="M0 14C-30-8-16-28 0-14 16-28 30-8 0 14z"/>`;
const drop = '<path fill="#39b6f2" d="M0-14Q12 2 0 10-12 2 0-14z"/>';
const nun = `<path fill="#2b2b38" d="M-36 0q4-66 16-94h40q12 28 16 94z"/><path fill="#2b2b38" d="M-35-80q-8-68 35-68t35 68z"/><circle cy="-112" r="25" fill="#fff"/>${face('#e8b48c', -111, 19)}<path stroke="#ffc53d" d="M0-72v24M-8-64H8"/>${arm('#2b2b38', 'M-20-76l-40 12')}<circle cx="-63" cy="-63" r="7" fill="#e8b48c"/>`;
const house = (c) => `<path fill="#fff6e0" d="M-55 0v-80H55V0z"/><path fill="${c}" d="M-66-80 0-132 66-80z"/><path fill="#86cdec" d="M18-62h24v24H18z"/>`;
const rain = (item, n, x0, x1, dur, a = 'cenaFall') => Array.from({ length: n }, (_, i) => g(x0 + ((x1 - x0) * ((i * 7) % n)) / n + 12, -30, item, an(a, dur, (i * dur) / n, 'infinite'))).join('');

// p(x, y, animação, tamanho) desenha a peça de quem caiu, com os pés em (x, y)
export const SCENES = {
  parati: { titulo: 'ASSALTO!', fala: 'Os piratas do Parati levaram a carteira. {n} foi assaltado!', arte: (p) => `${bg('#7fd0f5', '#2d9bd8', 215)}<path stroke="none" fill="#f0d08a" d="M0 262h640v58H0z"/>
    ${p(250, 292, an('cenaShake', 0.25, 0, 'infinite'))}
    ${g(440, 292, `<path fill="#8a4b22" d="M-20-10h190l-26 34H6z"/><path d="M85-10v-170"/><path fill="#2b2b38" d="M85-178h72l-14 24 14 24H85z"/><path stroke="#fff" stroke-width="5" d="M108-164l18 18M126-164l-18 18"/>${g(30, -8, man('#c98a5e', '#e4423f', '#2b2b38', '<path fill="#f5302c" d="M-27-120q2-26 27-26t27 26z"/><path fill="#1b1420" d="M2-124h16v12H2z"/>', arm('#e4423f', 'M-18-76l-52 4') + '<path fill="#d5dbe0" d="M-72-82l-54-22q-6 26 50 34z"/>'))}`, an('cenaRaid', 5.5))}
    ${g(250, 210, '<path fill="#8a4b22" d="M-20-14h40v28h-40z"/><path d="M-20-4h40"/><circle cx="12" cy="4" r="3" fill="#ffc53d"/>', an('cenaLoot', 5.5))}` },
  alto: { titulo: 'LADEIRA ABAIXO!', fala: '{n} escorregou na ladeira do Alto São Francisco e pagou pelo tombo.', arte: (p) => `${bg('#9adcf7', '#7ac26a', 290)}<path fill="#c98a5b" d="M0 60q120-6 230 90t410 142v28H0z"/><path stroke-dasharray="14 14" stroke="#fff" d="M20 82q110 0 210 86t360 134"/>
    ${g(70, 60, '<path fill="#fff" d="M-34 0v-50l34-26 34 26V0z"/><path d="M0-76v-26M-9-93H9"/><path fill="#1b1420" d="M-9 0v-24H9V0z"/>')}
    ${p(150, 104, an('cenaRoll', 4.2, 0.6))}${[0, 1, 2, 3].map((i) => g(230 + i * 85, 175 + i * 34, '<circle r="15" fill="#e6c9a4"/><circle cx="18" cy="5" r="10" fill="#e6c9a4"/>', an('cenaPuff', 1, 1.4 + i * 0.6))).join('')}` },
  janduis: { titulo: 'ESPETADA!', fala: '{n} sentou no cacto do Janduís e pagou o curativo.', arte: (p) => `${bg('#ffd98a', '#e8a552')}<circle cx="560" cy="60" r="34" fill="#ff7a0f"/>
    ${g(320, 280, '<path fill="#35b357" d="M-26 0v-120a26 26 0 0 1 52 0V0zM-26-40h-26a18 18 0 0 1-18-18v-38h24v28h20zM26-56h26a18 18 0 0 0 18-18v-34H46v26H26z"/><path stroke-width="3" d="M-10-120l-6-9M10-124l7-9M0-96v-12M-12-66v-12M12-70v-12M0-36v-12M-58-80l-10-5M58-90l10-5"/>', an('cenaSquash', 1.1, 0.7, 4))}
    ${p(320, 144, an('cenaOuch', 1.1, 0.4, 'infinite'))}${g(420, 80, '<path fill="#fff200" d="m0-34 9 20 22-6-10 20 18 14-23 5 1 23-17-15-17 15 1-23-23-5 18-14-10-20 22 6z"/>', an('cenaPop', 0.55, 0.8, 'infinite alternate'))}` },
  centro: { titulo: 'MULTA!', fala: '{n} parou em lugar proibido no Centro e levou uma multa.', arte: (p) => `${bg('#b9d7e8', '#7c8792')}<path fill="#93a4b3" d="M30 250V120h90v130zM140 250V80h110v170zM480 250V100h120v150z"/><path stroke="#fff" stroke-dasharray="30 22" stroke-width="7" d="M0 286h640"/>
    ${p(310, 296)}${g(410, 292, '<path d="M0 0v-120" stroke-width="8"/><circle cy="-140" r="32" fill="#fff"/><circle cy="-140" r="32" stroke="#f5302c" stroke-width="9"/><path stroke="#f5302c" stroke-width="9" d="M-22-162l44 44"/><path stroke-width="6" d="M-8-126v-28h9q9 0 9 8t-9 8h-9"/>')}
    ${g(230, 296, '<path fill="#ff7a0f" d="M-26 0 0-70 26 0z"/><path stroke="#fff" stroke-width="8" d="M-12-28h24"/>', an('cenaDrop', 0.7, 0.8))}
    ${g(310, 130, '<path fill="#fff" d="M-62-40H62v80H-62z"/><path d="M-44-22h50M-44-6h36M-44 10h44"/><path stroke="#f5302c" stroke-width="7" d="M14-20h40v36H14z"/><path stroke="#f5302c" stroke-width="6" d="M24-10l20 16M44-10 24 6"/>', an('cenaStamp', 0.8, 1.7))}` },
  boi: { titulo: 'OLHA O BOI!', fala: 'O boi do Boichoco não gostou da visita. {n} saiu voando!', arte: (p) => `${bg('#9adcf7', '#8ccf5d')}<path d="M0 238h640M60 238v30M190 238v30M320 238v30M450 238v30M580 238v30" stroke="#8a4b22" stroke-width="8"/>
    ${p(380, 292, an('cenaLaunch', 4.6, 1.5))}
    ${g(150, 294, '<path fill="#a4511f" d="M-90-92q60-24 122-6l34 10v34l-26 10H-70q-24-4-20-48z"/><path fill="#a4511f" d="M-76-50V0h20v-34M-40-42V0h20v-34M14-42V0h20v-34M40-42V0h18v-46"/><path fill="#a4511f" d="M48-124h44l16 44-12 24H60z"/><path fill="#fff" d="M54-120q-24-4-18-32 10 16 30 18zM88-120q24-4 22-32-10 16-30 18z"/><path fill="#f2c3b4" d="M66-70h38l-6 18H72z"/><path stroke-width="5" d="M70-98v5M92-98v5"/><path d="M62-110l14 6M100-110l-12 6"/><path d="M-90-86q-24 10-20 40"/>', an('cenaCharge', 4.6, 0.3))}
    ${[0, 1, 2].map((i) => g(90 + i * 100, 286, '<circle r="16" fill="#e6d6b0"/><circle cx="20" cy="6" r="11" fill="#e6d6b0"/>', an('cenaPuff', 0.9, 0.7 + i * 0.3))).join('')}` },
  buraco: { titulo: 'TIBUM!', fala: "{n} caiu no buraco do Buraco D'Água e pagou pela natação.", arte: (p) => `${bg('#a8dcf5', '#76808b', 170)}<path stroke="#fff" stroke-dasharray="34 24" stroke-width="6" d="M0 190h640"/><ellipse cx="320" cy="262" rx="190" ry="42" fill="#4a525b"/><ellipse cx="320" cy="266" rx="172" ry="33" fill="#1f86e0"/>
    ${p(320, 262, an('cenaDive', 3.4, 0.4))}<path stroke="none" fill="#1f86e0" d="M160 266q160 48 320 0-20 32-160 32t-160-32z"/>
    ${[-70, -40, 0, 40, 70].map((x, i) => g(320 + x, 250, drop, `style="--x:${x}px;animation:cenaSplash 1s ${1.5 + (i % 2) * 0.1}s both"`)).join('')}
    ${g(440, 262, '<path fill="#ffd34d" d="M-30-16q-8 30 28 28t34-24l12-6-14-8q-2-26-22-26t-18 24q-12 0-20 12z"/><path stroke-width="5" d="M12-36v2"/><path fill="#ff7a0f" d="M28-32l20 5-18 7z"/>', an('cenaBob', 1.3, 0, 'infinite'))}` },
  fruta: { titulo: 'CHUVA DE MANGA!', fala: 'Choveu manga na cabeça. {n} pagou a feira inteira da Frutilândia.', arte: (p) => `${bg('#bdeaff', '#8ccf5d')}<path fill="#a4622c" d="M92 262V120h34v142z"/><circle cx="110" cy="84" r="76" fill="#2fb457"/><circle cx="60" cy="120" r="40" fill="#2fb457"/><circle cx="170" cy="112" r="44" fill="#2fb457"/>
    ${p(340, 292, an('cenaShake', 0.35, 0.6, 'infinite'))}${rain('<path fill="#ffb300" d="M-18 4q0-24 20-22t18 24-20 20T-18 4z"/><path stroke="#2f9e44" stroke-width="5" d="M2-18l5-9"/>', 11, 210, 500, 1.7)}
    ${[240, 290, 400, 450].map((x, i) => g(x, 288, '<path fill="#ffb300" d="M-18 4q0-24 20-22t18 24-20 20T-18 4z"/>', an('cenaPop', 0.4, 1.2 + i * 0.4))).join('')}` },
  cohab: { titulo: 'CASA ERRADA!', fala: 'É tudo igual! {n} entrou na casa errada na Cohab e o dono cobrou.', arte: (p) => `${bg('#a8dcf5', '#8ccf5d')}${[110, 320, 530].map((x) => g(x, 270, `${house('#f0302f')}<path fill="#1f56e0" d="M-26 0v-54h30V0z"/>`)).join('')}
    ${p(200, 300, an('cenaKnock', 5.6, 0.2))}
    ${g(332, 288, man('#8a5636', '#ffb300', '#3a5a9a', '<path fill="#fff" d="M-26-124q2-20 26-20 26 0 30 14l14 14-22-4z"/><path d="M-14-124l9 4M14-124l-9 4"/>', arm('#ffb300', 'M20-76l30-24')), an('cenaPop', 0.5, 2.6))}
    ${g(400, 96, '<path fill="#fff" d="M-44-34h88v54h-50l-20 20v-20h-18z"/><path stroke="#f5302c" stroke-width="10" d="M0-24v20M0 6v1"/>', an('cenaPop', 0.4, 3.1))}` },
  dom: { titulo: 'PORTÃO FECHOU!', fala: '{n} ficou preso no portão eletrônico do Dom Eliseu. Só abre pagando.', arte: (p) => `${bg('#c9b8f5', '#9aa3ad')}<path fill="#fff" d="M60 250V70h520v180z"/><path fill="#7a3fd0" d="M40 70V40h560v30z"/><path fill="#8fd6ee" d="M100 100h90v60h-90zM450 100h90v60h-90z"/>
    ${p(320, 290)}${[-1, 1].map((d) => `<g style="--d:${d}">${g(320 + d * 82, 296, `<path fill="#d5dbe0" fill-opacity=".85" d="M-80-150H80V0H-80z"/><path stroke-width="6" d="M-54-150V0M-27-150V0M0-150V0M27-150V0M54-150V0M-80-75H80"/>`, an('cenaGate', 1.5, 0.6))}</g>`).join('')}
    ${g(530, 210, '<path fill="#2b2b38" d="M-18-28h36v50h-36z"/><circle cy="-12" r="8" fill="#f5302c"/>', an('cenaPop', 0.4, 0, 'infinite alternate'))}` },
  green: { titulo: 'COISA DE RICO!', fala: 'Só de pisar no mármore do Green Valley já veio a conta. {n} pagou o cafezinho.', arte: (p) => `${bg('#0c7a4e', '#f3ead2')}<path stroke="none" fill="#e2d3ab" d="M0 250h80l-60 70H0zM160 250h80l-20 70h-100zM320 250h80l60 70H340zM480 250h80l80 58v12h-60z"/>
    <path fill="#ffc53d" d="M70 250V40h26v210zM544 250V40h26v210z"/>${g(320, 0, '<path d="M0 0v34"/><path fill="#ffe066" d="M-70 34H70L44 62h-88z"/><circle cx="-52" cy="72" r="9" fill="#fff"/><circle cx="-18" cy="80" r="9" fill="#fff"/><circle cx="18" cy="80" r="9" fill="#fff"/><circle cx="52" cy="72" r="9" fill="#fff"/>', an('cenaSway', 2.4, 0, 'infinite alternate'))}
    <path stroke="none" fill="#c5203a" d="M190 262h260l60 58H130z"/>${p(270, 298, an('cenaShrink', 2, 1))}
    ${g(470, 298, man('#e3b088', '#2b2b38', '#2b2b38', '<path fill="#5a5560" d="M-27-118q0-26 27-26t27 26q-14-14-27-12t-27 12z"/><path fill="#fff" d="M-9-90H9L0-52z"/><path fill="#c5203a" d="M0-84l-13-7v14zM0-84l13-7v14z"/>', arm('#2b2b38', 'M-18-76l-44-14') + '<path fill="#d5dbe0" d="M-110-92h70l-10 9h-50z"/><path fill="#fff" d="M-94-94v-42h36v42z"/><path stroke-width="3" d="M-88-126h24M-88-116h24M-88-106h14"/>'), an('cenaInR', 1.4, 0.3))}
    ${rain(coin, 9, 110, 540, 2.2)}` },
  calcinhaRosa: { titulo: 'PRESO NO VARAL!', fala: '{n} se enroscou no varal do Bambam e pagou a lavanderia.', arte: (p) => `${bg('#ffd3e6', '#8ccf5d')}<path stroke="#8a4b22" stroke-width="12" d="M50 270V70M590 270V70"/><path stroke-width="4" d="M50 84q270 60 540 0"/>
    ${[[130, '#ff5ca8'], [220, '#ffd51f'], [420, '#27bdf5'], [510, '#ff5ca8']].map(([x, c], i) => g(x, 108, `<path fill="${c}" d="M-34 0h68l-5 18q-22 4-22 30H-7q0-26-22-30z"/><path stroke-width="6" d="M-28-5v12M28-5v12"/>`, an('cenaSway', 1.1, i * 0.15, 'infinite alternate'))).join('')}
    ${p(320, 218, an('cenaHang', 1.3, 0, 'infinite alternate'))}<path stroke-width="8" stroke="#ffc53d" d="M296 104v18M344 104v18"/>` },
  calcinhaRoxa: { titulo: 'NO MEIO DO DESFILE!', fala: '{n} invadiu o desfile da Vaneide e teve que pagar o figurino.', arte: (p) => `${bg('#4a1a78', '#2a0f45')}<path stroke="none" fill="#ffe066" fill-opacity=".28" d="M150 0l100 290h150L490 0z"/><path fill="#d9cfe8" d="M220 252h200l80 68H140z"/>
    ${[0, 1].map((i) => `<path fill="#c5203a" d="${i ? 'M640 0v270q-50 0-66-30-14-120-70-240z' : 'M0 0v270q50 0 66-30 14-120 70-240z'}"/>`).join('')}
    ${p(320, 304, an('cenaCatwalk', 4.5))}${g(320, 40, '<path fill="#a35be0" d="M-44-14h88l-6 22q-28 5-28 38h-20q0-33-28-38z"/>', an('cenaSway', 0.9, 0, 'infinite alternate'))}
    ${[[110, 90], [530, 70], [90, 190], [555, 180], [180, 40]].map(([x, y], i) => g(x, y, '<path fill="#fff" stroke="none" d="m0-22 5 17 17 5-17 5-5 17-5-17-17-5 17-5z"/>', an('cenaFlash', 0.8, i * 0.17, 'infinite'))).join('')}` },
  chafariz: { titulo: 'BANHO SURPRESA!', fala: 'O Chafariz ligou bem na hora! {n} pagou o banho.', arte: (p) => `${bg('#bdeaff', '#c9b99a')}
    <path stroke="#39b6f2" stroke-width="26" d="M320 230V150"/>${p(320, 152, an('cenaJet', 1, 0, 'infinite alternate'))}
    ${[-120, -80, -40, 40, 80, 120].map((x, i) => g(320 + x * 0.3, 190, drop, `style="--x:${x}px;animation:cenaSplash 1.1s ${i * 0.16}s infinite"`)).join('')}
    <path fill="#d5dbe0" d="M160 226h320l-40 50H200z"/><path stroke="none" fill="#39b6f2" d="M178 232h284l-8 12H186z"/><path fill="#d5dbe0" d="M290 276h60v26h-60zM250 302h140v14H250z"/>` },
  escola: { titulo: 'AS FREIRAS TE PEGARAM!', fala: '{n} teve que pagar a taxinha das freiras do Educandário. E sem dar um pio!', arte: (p) => `${bg('#ffe9a8', '#d9a05a')}<path fill="#ffd34d" d="M110 250V90h420v160z"/><path fill="#f5302c" d="M90 90 320 10 550 90z"/><circle cx="320" cy="60" r="16" fill="#fff"/><path fill="#8fd6ee" d="M150 120h56v50h-56zM434 120h56v50h-56z"/><path fill="#8a4b22" d="M284 250V150h72v100z"/>
    ${p(300, 292, an('cenaCarry', 5.6))}${g(390, 296, nun + g(92, 4, nun), an('cenaChase', 5.6))}
    ${g(520, 60, '<path fill="#ffc53d" d="M-26 20q6-8 6-24 0-22 20-22t20 22q0 16 6 24z"/><circle cy="25" r="6" fill="#ffc53d"/>', an('cenaRing', 0.35, 0, 'infinite alternate'))}` },
  sol: { titulo: 'TOSTOU!', fala: 'O sol do Josivan Solar não perdoa. {n} pagou até o protetor.', arte: (p) => `${bg('#ffb84d', '#e8893a')}${[60, 170, 480, 590].map((x) => g(x, 276, '<path fill="#1f56e0" d="M-46 0l14-44h64L46 0z"/><path stroke="#fff" stroke-width="3" d="M-38-22h76M-12-44l-4 44M12-44l4 44"/><path d="M0 0v20"/>')).join('')}
    ${g(320, 74, '<path stroke="#ffd51f" stroke-width="12" d="M0-66v-14M0 66v14M-66 0h-14M66 0h14M-47-47l-10-10M47-47l10-10M-47 47l-10 10M47 47l10 10"/>', an('cenaSpin', 6, 0, 'infinite'))}${g(320, 74, '<circle r="50" fill="#ffd51f"/><path fill="#1b1420" d="M-34-14h30v10q-15 14-30 0zM4-14h30v10q-15 14-30 0z"/><path d="M-34-14h68M-16 20q16 14 32 0"/>', an('cenaBeat', 1, 0, 'infinite'))}
    <path stroke="none" fill="#fff200" fill-opacity=".45" d="M290 124h60l50 170H240z"/>${p(320, 296, an('cenaToast', 3, 0.5))}
    ${[280, 320, 360].map((x, i) => g(x, 190, '<path stroke="#7a7480" stroke-width="7" d="M0 0q12-12 0-24t0-24"/>', an('cenaSmoke', 1.4, i * 0.3, 'infinite'))).join('')}` },
  latinha: { titulo: 'IMPOSTO DO AMOR', fala: 'É taxa, mas é com carinho! {n} recebeu um abraço e perdeu 200.', arte: (p) => `${bg('#ff9ec4', '#ff6f9f')}${g(320, 150, `<g transform="scale(7.500)" stroke-width=".7">${heart('#ff4d7e')}</g>`, an('cenaBeat', 0.9, 0, 'infinite'))}
    ${p(250, 292, an('cenaHugL', 3, 0.4))}
    ${g(400, 292, `<path fill="#d5dbe0" d="M-32-150h64l10 16h-84z"/><path fill="#16a3a0" d="M-42-134h84v112h-84z"/><path fill="#d5dbe0" d="M-42-22h84L32-6h-64z"/><path fill="#fff3c4" d="M-42-112h84v56h-84z"/><path stroke-width="6" d="M-15-98v6M15-98v6"/><path d="M-14-80q14 15 28 0"/><circle cx="-26" cy="-80" r="6" fill="#ff7a9c" stroke="none"/><circle cx="26" cy="-80" r="6" fill="#ff7a9c" stroke="none"/><path d="M-18-6V8M18-6V8" stroke-width="8"/>${arm('#16a3a0', 'M-42-74q-40-20-66 8')}${arm('#16a3a0', 'M42-74q20 6 16 30')}`, an('cenaHugR', 3, 0.4))}
    ${[60, 130, 190, 460, 520, 590].map((x, i) => g(x, 320, heart(i % 2 ? '#fff' : '#ff2f62'), an('cenaRise', 2.6, i * 0.42, 'infinite'))).join('')}` },
  pedro: { titulo: 'PEDRO IGOR ENTROU NA CALL', fala: 'Pedro Igor entrou na call e {n} teve que pagar 100 pila por ter humilhado ele!', arte: (p) => `${bg('#23263a', '#23263a')}<rect x="40" y="22" width="265" height="232" rx="18" fill="#3a3f5c"/><rect x="335" y="22" width="265" height="232" rx="18" fill="#14a64a"/><rect x="335" y="22" width="265" height="232" rx="18" stroke="#fff200" stroke-width="7" ${an('cenaFlash', 1, 0, 'infinite alternate')}/>
    ${p(172, 236, an('cenaShake', 0.3, 1.4, 'infinite'), 170)}
    ${g(467, 254, PEDRO(), an('cenaInB', 0.9, 0.4))}
    ${g(320, 286, '<rect x="-120" y="-22" width="240" height="44" rx="22" fill="#12141f"/><circle cx="-66" r="14" fill="#5a607e"/><circle r="14" fill="#5a607e"/><circle cx="66" r="14" fill="#f5302c"/><path stroke="#fff" d="M58 3q8-7 16 0"/>')}
    ${g(560, 60, '<path stroke="#fff" stroke-width="6" d="M-14-10v20M0-20v40M14-8v16"/>', an('cenaBeat', 0.5, 0, 'infinite'))}` },
};
// Rapaz moreno, de óculos e cabelo preto. Também é o desenho da casa no tabuleiro.
export function PEDRO() {
  return `<path fill="#1f56e0" d="M-84 0q0-62 58-66h52q58 4 58 66z"/><path fill="#a56b43" d="M-20-84h40v26q-20 18-40 0z"/><circle cy="-116" r="50" fill="#a56b43"/><circle cx="-50" cy="-112" r="10" fill="#a56b43"/><circle cx="50" cy="-112" r="10" fill="#a56b43"/>
    <path fill="#15131a" d="M-53-118q-8-64 53-64t53 64q-10-10-14-28-22 12-46 4-22-2-32 8-8 6-14 16z"/><path stroke-width="5" d="M-36-134q12-8 24-2M12-136q12-6 24 2"/>
    <rect x="-42" y="-126" width="36" height="28" rx="9" fill="#dff3ff" fill-opacity=".75" stroke-width="6"/><rect x="6" y="-126" width="36" height="28" rx="9" fill="#dff3ff" fill-opacity=".75" stroke-width="6"/><path stroke-width="6" d="M-6-114H6"/><path stroke-width="7" d="M-22-113v5M24-113v5"/><path d="M-14-84q14-8 28 0"/>`;
}
export const drawScene = (key, img) => {
  const s = SCENES[key]; if (!s) return '';
  const piece = (x, y, anim = '', size = 112) => g(x, y, `<image href="${img}" x="${-size / 2}" y="${-size}" width="${size}" height="${size}" style="image-rendering:${img.length < 4000 ? 'pixelated' : 'auto'}"/>`, anim);
  return `<svg class="cena" viewBox="0 0 640 320" fill="none" stroke="${K}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${s.arte(piece)}</svg>`;
};
