/* ==================================================
   Eco-Window IoT Simulator & Landing Page JS (Unified Architecture)
   Team: 부경대학교 부산야호팀
   최종 디버그 및 폴리싱 완료 버전 (60초 시연 모드 탑재)
   ================================================== */

// ----------------------------------------------------
// [1. 통합 상태 관리 객체 (Unified State Model)]
// ----------------------------------------------------
let simState = {
  tempOut: 25.1,
  tempIn: 28.4,
  humidityIn: 67,
  windSpeed: 3.5,
  dust: 15,
  rainVal: 4095,      // 4095: 건조, < 2000: 비 감지
  controlMode: 'AUTO',
  manualAngle: 0,
  currentAngle: 0,
  blindState: 'open', // open, half, closed
  fanActive: false,
  apiOnline: true,
  lastApiSyncTime: '16:00:00',
  heartbeatCount: 0,
  targetTemp: 24.0,
  settings: {
    autovent: true,
    autorain: true,
    autodust: true,
    push: true
  },
  // 이전 로깅 캐싱 (터미널 스팸 방지)
  lastLoggedAngle: -1,
  lastLoggedMode: ''
};

// 2채널 실시간 트렌드용 이력 데이터
let chartHistory = {
  outTemps: [25, 26, 26.5, 27, 27.5, 28, 28, 28.5, 28, 28, 28.2, 28.1, 28.0, 28.0, 25.1],
  inTemps:  [24, 24.2, 24.5, 24.8, 25.0, 25.2, 25.4, 25.6, 25.7, 25.8, 25.9, 26.0, 26.0, 26.0, 28.4]
};

// ----------------------------------------------------
// [2. 뷰 전환 제어 (View Toggling & Navigation)]
// ----------------------------------------------------
function showLandingPage() {
  document.getElementById('demo-app-container').style.display = 'none';
  document.getElementById('landing-page-wrap').style.display = 'block';
  appendLog('[SYSTEM] 서비스 소개 피칭 페이지를 조회합니다.', 'text-muted');
  
  // 랜딩페이지 슬라이더 그래픽 싱크
  setTimeout(() => {
    const landingHeroGraphic = document.getElementById('sliding-pane');
    if (landingHeroGraphic) {
      const offset = -(simState.currentAngle / 90) * 110;
      landingHeroGraphic.style.transform = `translateX(${offset}px)`;
    }
  }, 100);
}

function showAppDashboard() {
  document.getElementById('landing-page-wrap').style.display = 'none';
  document.getElementById('demo-app-container').style.display = 'block';
  appSwitchTab('home');
  runDecisionEngine();
  appendLog('[SYSTEM] 대시보드 시뮬레이터 앱으로 복귀합니다.', 'text-cyan');
}

// 개발자 시뮬레이션 패널 열고 닫기
function toggleDevSimCollapse() {
  const content = document.getElementById('dev-sim-content');
  const arrow = document.getElementById('dev-sim-arrow');
  if (content.classList.contains('open')) {
    content.classList.remove('open');
    arrow.textContent = '▼';
  } else {
    content.classList.add('open');
    arrow.textContent = '▲';
  }
}

// 탭 스위치
function appSwitchTab(tabName) {
  // 1. 탭 판넬 숨김/활성화
  const panes = document.querySelectorAll('.tab-content-pane');
  panes.forEach(pane => pane.classList.remove('active'));
  
  const targetPane = document.getElementById(`tab-${tabName}`);
  if (targetPane) targetPane.classList.add('active');

  // 2. 모바일 하단 바 네비게이션 액티브 클래스 동기화
  const navItems = document.querySelectorAll('.app-bottom-nav .nav-item');
  navItems.forEach(item => item.classList.remove('active'));
  
  navItems.forEach(item => {
    if (item.getAttribute('onclick') && item.getAttribute('onclick').includes(tabName)) {
      item.classList.add('active');
    }
  });

  // 3. 데스크톱 상단 네비게이션 버튼 동기화
  const deskNavBtns = document.querySelectorAll('.app-desktop-nav .desk-nav-item');
  deskNavBtns.forEach(btn => btn.classList.remove('active'));
  
  const selectedBtn = document.getElementById(`desk-nav-${tabName}`);
  if (selectedBtn) selectedBtn.classList.add('active');

  // 4. 모바일 화면에서 "제어" 탭 선택 시에만 시각화 영역(창문 애니메이션) 노출
  const visPanel = document.getElementById('app-visualizer-panel');
  const tabPane = document.getElementById('app-tab-panel');

  if (window.innerWidth < 1024) {
    if (tabName === 'control') {
      visPanel.style.display = 'flex';
      tabPane.style.display = 'none';
    } else {
      visPanel.style.display = 'none';
      tabPane.style.display = 'flex';
    }
  } else {
    visPanel.style.display = 'flex';
    tabPane.style.display = 'flex';
  }
}

// 화면 사이즈 리사이즈 대응
window.addEventListener('resize', () => {
  const isAppVisible = document.getElementById('demo-app-container').style.display === 'block';
  if (isAppVisible) {
    const activeNav = document.querySelector('.app-bottom-nav .nav-item.active');
    if (activeNav) {
      const tabAttr = activeNav.getAttribute('onclick');
      const matches = tabAttr.match(/'([^']+)'/);
      if (matches && matches[1]) {
        appSwitchTab(matches[1]);
      }
    }
  }
});


// ----------------------------------------------------
// [3. 센서 슬라이더 및 시뮬레이터 동기화]
// ----------------------------------------------------
function updateSimulatorInputs() {
  const inTempOut = document.getElementById('input-temp-out');
  const inTempIn = document.getElementById('input-temp-in');
  const inHumIn = document.getElementById('input-hum-in');
  const inWind = document.getElementById('input-wind');
  const inDust = document.getElementById('input-dust');
  const inRain = document.getElementById('input-rain');

  if (inTempOut) simState.tempOut = parseFloat(inTempOut.value);
  if (inTempIn) simState.tempIn = parseFloat(inTempIn.value);
  if (inHumIn) simState.humidityIn = parseInt(inHumIn.value);
  if (inWind) simState.windSpeed = parseFloat(inWind.value);
  if (inDust) simState.dust = parseInt(inDust.value);
  if (inRain) simState.rainVal = parseInt(inRain.value);

  // 개발자용 텍스트 레이블 실시간 갱신
  document.getElementById('val-temp-out').textContent = `${simState.tempOut.toFixed(1)} °C`;
  document.getElementById('val-temp-in').textContent = `${simState.tempIn.toFixed(1)} °C`;
  document.getElementById('val-hum-in').textContent = `${simState.humidityIn} %`;

  // 풍속 설명
  let windText = '보통';
  if (simState.windSpeed >= 10.0) windText = '위험 (차단)';
  else if (simState.windSpeed >= 5.0) windText = '강함';
  document.getElementById('val-wind').textContent = `${simState.windSpeed.toFixed(1)} m/s (${windText})`;

  // 미세먼지 설명
  let dustText = '좋음';
  if (simState.dust > 150) dustText = '매우 나쁨';
  else if (simState.dust > 80) dustText = '나쁨';
  else if (simState.dust > 30) dustText = '보통';
  document.getElementById('val-dust').textContent = `${simState.dust} ㎍/㎥ (${dustText})`;

  // 우적 설명
  let rainText = '건조 상태';
  if (simState.rainVal < 1500) rainText = '폭우';
  else if (simState.rainVal < 2000) rainText = '빗방울';
  document.getElementById('val-rain').textContent = `${rainText} (${simState.rainVal})`;

  // 종합 의사 결정 가동
  runDecisionEngine();
}


// ----------------------------------------------------
// [4. 의사결정 추론 엔진 (Priority-based Decision Engine)]
// ----------------------------------------------------
function runDecisionEngine() {
  let targetAngle = 0;
  let activeRule = '없음';
  let oledStatus = 'AUTO_CLOSE';
  let aiExplanation = '';
  
  let recAction = '창문 완전히 닫기';
  let recTime = '-';
  let recSavings = '-';

  // 검증 플래그
  const isRain = (simState.rainVal < 2000);
  const isWind = (simState.windSpeed >= 10.0);
  const isDust = (simState.dust > 80);

  // 시나리오 오버라이드 유무 식별
  const isAfternoonScen = (simState.tempIn === 30.2 && simState.tempOut === 26.1 && simState.dust === 15 && !isRain);
  const isSleepScen = (simState.tempIn === 25.8 && simState.tempOut === 21.5 && simState.dust === 20 && !isRain);

  // [1순위 우선 규칙: 비 감지]
  if (isRain) {
    targetAngle = 0;
    simState.fanActive = false;
    activeRule = '1순위: 우적 안전 규칙 (ESP32 로컬)';
    oledStatus = 'WARN_RAIN';
    aiExplanation = '우적 안전 규칙이 수동 명령보다 우선 적용되었습니다. 비가 감지되는 동안에는 수동으로 개방할 수 없습니다.';
    
    recAction = '창문 즉시 폐쇄 (우적 대기)';
    recTime = '-';
    recSavings = '-';

    if (simState.lastLoggedAngle !== 0 || simState.lastLoggedMode !== 'RAIN') {
      appendLog('[ESP32] [SAFETY RULE] 빗물 감지. 즉시 창문 강제 폐쇄 (SG90: 0°).', 'text-red');
      simState.lastLoggedMode = 'RAIN';
    }
  }
  // [2순위 우선 규칙: API 오프라인 안전 대기]
  else if (!simState.apiOnline && simState.controlMode === 'AUTO') {
    targetAngle = 0;
    simState.fanActive = false;
    activeRule = '2순위: API 오프라인 안전 대기 규칙';
    oledStatus = 'API_OFFLINE';
    aiExplanation = '날씨 및 대기질 API 연결이 끊겨 강풍과 미세먼지 상태를 확인할 수 없습니다. 안전을 위해 자동 개방을 보류하고 창문을 닫아 유지합니다.';
    
    recAction = '창문 완전히 닫기';
    recTime = '-';
    recSavings = '-';

    if (simState.lastLoggedAngle !== 0 || simState.lastLoggedMode !== 'API_OFFLINE') {
      appendLog('[SYSTEM] [SAFETY RULE] API 오프라인 상태 진입. 자동 환기 동작 보류 및 창문 폐쇄.', 'text-yellow');
      simState.lastLoggedMode = 'API_OFFLINE';
    }
  }
  // [3순위 우선 규칙: 강풍 경보]
  else if (isWind) {
    targetAngle = 0;
    simState.fanActive = false;
    activeRule = '3순위: 강풍 안전 규칙 (날씨 API)';
    oledStatus = 'WARN_WIND';
    aiExplanation = '강풍 안전 규칙이 수동 명령보다 우선 적용되었습니다. 강풍이 감지되는 동안에는 수동으로 개방할 수 없습니다.';
    
    recAction = '창문 즉시 폐쇄 (강풍 대기)';
    recTime = '-';
    recSavings = '-';

    if (simState.lastLoggedAngle !== 0 || simState.lastLoggedMode !== 'WIND') {
      appendLog(`[API] [SAFETY RULE] 강풍 감지 (${simState.windSpeed}m/s). 기구 보호를 위해 창문을 닫았습니다.`, 'text-red');
      simState.lastLoggedMode = 'WIND';
    }
  }
  // [4순위 우선 규칙: 미세먼지 나쁨]
  else if (simState.controlMode === 'AUTO' && isDust && simState.settings.autodust) {
    targetAngle = 0;
    simState.fanActive = false;
    activeRule = '4순위: 미세먼지 자동제어 규칙 (대기질 API)';
    oledStatus = 'WARN_DUST';
    aiExplanation = `실외 미세먼지 API 수치가 ‘나쁨’ 상태로 진입하면, 대기질 API 기반 4순위 자동제어 규칙에 따라 창문을 완전히 닫습니다.`;
    
    recAction = '창문 완전히 닫기 & 환기팬 OFF';
    recTime = '-';
    recSavings = '-';

    if (simState.lastLoggedAngle !== 0 || simState.lastLoggedMode !== 'DUST') {
      appendLog(`[API] [AUTO RULE] 미세먼지 나쁨 수치 감지 (${simState.dust}㎍/㎥). 창호 자동 폐쇄.`, 'text-red');
      simState.lastLoggedMode = 'DUST';
    }
  }
  // [5순위 우선 규칙: 자연 환기 / 냉방 조건]
  else if (simState.controlMode === 'AUTO' && simState.tempOut < simState.tempIn && simState.tempIn > simState.targetTemp && simState.settings.autovent) {
    activeRule = '5순위: 자연 환기 규칙 (온습도 센서 비교)';
    oledStatus = 'NAT_COOL';
    
    // 시나리오 튜닝
    if (isAfternoonScen) {
      targetAngle = 54; // 60% open
      aiExplanation = '현재 실내 온도가 30.2℃로 무덥지만, 외부 기온이 26.1℃로 비교적 시원하고 공기질이 양호합니다. 에어컨 가동 대신 자연 환기로 집을 식히는 것을 적극 추천합니다.';
      recAction = '창문 60% 열기';
      recTime = '20분';
      recSavings = '냉방 에너지 12% 절감 (예상값)';
    } else if (isSleepScen) {
      targetAngle = 18; // 20% open
      simState.fanActive = true;
      aiExplanation = '취침 최적 관리 모드입니다. 새벽 한기에 대비하여 미풍 유입 각도(20% 개방)를 형성하고, 소음 없는 자연환기 팬 가동과 빛 차단용 블라인드 닫기를 시행합니다.';
      recAction = '창문 20% 개방 & 블라인드 닫기';
      recTime = '상시 환기';
      recSavings = '쾌적 수면 케어';
    } else {
      targetAngle = 36; // 40% open (기본 최적 권장값)
      aiExplanation = `현재 외부 온도는 실내보다 ${(simState.tempIn - simState.tempOut).toFixed(1)}°C 낮고 미세먼지가 좋습니다. 창문을 40% 열어 자연환기하면 냉방 에너지를 절약할 수 있습니다.`;
      recAction = '창문 40% 열기';
      recTime = '15분';
      recSavings = '냉방 에너지 8% 절감 (예상값)';
    }

    if (simState.lastLoggedAngle !== targetAngle || simState.lastLoggedMode !== 'COOL') {
      appendLog(`[ESP32] [AUTO RULE] 자연 환기 가동 (SG90: ${targetAngle}°).`, 'text-green');
      simState.lastLoggedMode = 'COOL';
    }
  }
  // [6순위: 평상시 또는 수동 제어]
  else {
    if (simState.controlMode === 'AUTO') {
      targetAngle = 0;
      activeRule = '6순위: 에어컨 냉기 보존 규칙 (자율 판단)';
      oledStatus = 'AC_SAVING';
      aiExplanation = '외부 온도가 실내 온도보다 높아 환기를 시킬 시 내부 온도가 동반 상승하여 에어컨 소비 전력이 과소비될 우려가 있습니다. 창문을 닫고 냉기를 보존합니다.';
      recAction = '창문 완전히 닫기';
      recTime = '-';
      recSavings = '-';

      if (simState.lastLoggedAngle !== 0 || simState.lastLoggedMode !== 'AC') {
        appendLog('[ESP32] [AUTO RULE] 외부 기온 고온. 냉기 보존 창문 폐쇄 유지.', 'text-cyan');
        simState.lastLoggedMode = 'AC';
      }
    } else {
      // MANUAL 모드
      targetAngle = simState.manualAngle;
      oledStatus = 'MANUAL_OP';
      
      if (!simState.apiOnline) {
        activeRule = '6순위: 수동 개폐 제어 (API 오프라인 경고)';
        aiExplanation = `현재 대기질 및 날씨 API가 오프라인 상태이나, 사용자의 판단에 따라 수동 원격 제어를 진행하고 있습니다.`;
      } else {
        activeRule = '6순위: 수동 개폐 제어 (안전 규칙 충족 상태)';
        aiExplanation = `사용자가 수동 개폐 제어(목표 각도: ${targetAngle}°)를 실행 중입니다. 안전 저해 요인이 없어 수동 명령이 활성화됩니다.`;
      }
      
      recAction = '수동 조작 모드';
      recTime = '-';
      recSavings = '-';

      if (simState.lastLoggedAngle !== targetAngle || simState.lastLoggedMode !== 'MANUAL') {
        appendLog(`[ESP32] [MANUAL] 사용자 수동 조작 반영 (SG90: ${targetAngle}°).`, 'text-yellow');
        simState.lastLoggedMode = 'MANUAL';
      }
    }
  }

  simState.currentAngle = targetAngle;
  let percent = Math.round((targetAngle / 90) * 100);

  // ----------------------------------------------------
  // [5. 물리 기기 및 대시보드 뷰 일괄 동기화 (DOM Sync)]
  // ----------------------------------------------------
  
  // A. [제안서용 대시보드 갱신] (기존 DOM 존재 시에만)
  const lpActiveRule = document.getElementById('active-rule-text');
  const lpAiInsight = document.getElementById('ai-insight-text');
  const lpServoAngle = document.getElementById('servo-angle');
  
  if (lpActiveRule) lpActiveRule.textContent = activeRule;
  if (lpAiInsight) lpAiInsight.textContent = aiExplanation;
  
  if (lpServoAngle) {
    if (targetAngle === 0) {
      lpServoAngle.textContent = '0° (완전히 닫힘)';
      lpServoAngle.className = 'text-danger';
    } else if (targetAngle === 90) {
      lpServoAngle.textContent = '90° (완전히 열림)';
      lpServoAngle.className = 'text-mint';
    } else {
      lpServoAngle.textContent = `${targetAngle}° (일부 열림)`;
      lpServoAngle.className = 'text-warning';
    }
  }

  // B. [스마트홈 대시보드 갱신]
  document.getElementById('app-stat-temp-in').textContent = `${simState.tempIn.toFixed(1)}℃`;
  document.getElementById('app-stat-hum-in').textContent = `${simState.humidityIn}%`;
  document.getElementById('app-stat-temp-out').textContent = `${simState.tempOut.toFixed(1)}℃`;
  
  // 대시보드 미세먼지 수치
  let dustStr = '좋음';
  if (simState.dust > 150) dustStr = '매우 나쁨';
  else if (simState.dust > 80) dustStr = '나쁨';
  else if (simState.dust > 30) dustStr = '보통';
  document.getElementById('app-stat-dust').textContent = `${dustStr} (${simState.dust} ㎍/㎥)`;
  
  // 대시보드 창문 텍스트
  document.getElementById('app-stat-window').textContent = percent === 0 ? '닫힘' : `${percent}% 열림`;
  
  // 실내 쾌적도 연동 판정
  const comfortCard = document.getElementById('app-stat-comfort-card');
  const comfortVal = document.getElementById('app-stat-comfort');
  if (comfortCard) {
    comfortCard.className = 'status-card'; // 클래스 리셋
    if (simState.tempIn >= 30 || simState.humidityIn >= 75) {
      comfortVal.textContent = '불쾌';
      comfortCard.classList.add('highlight-danger');
    } else if (simState.tempIn >= 28 || simState.humidityIn >= 65) {
      comfortVal.textContent = '주의';
      comfortCard.classList.add('highlight-caution');
    } else {
      comfortVal.textContent = '쾌적';
      comfortCard.classList.add('highlight-good');
    }
  }

  // C. [AI 추천 텍스트 갱신]
  document.getElementById('app-rec-text').textContent = aiExplanation;
  document.getElementById('app-rec-text-tab').textContent = aiExplanation;
  document.getElementById('app-rec-action').textContent = recAction;
  document.getElementById('app-rec-time').textContent = recTime;
  document.getElementById('app-rec-savings').textContent = recSavings;

  // D. [창문 물리 애니메이션 갱신 (슬라이딩)]
  appUpdateWindowGraphic(percent);

  // E. [블라인드 슬랫 각도 갱신]
  appUpdateBlindSlats(simState.blindState);

  // F. [환기팬 버튼 액티브 및 라벨 상태 갱신]
  appSyncFanUI();

  // G. [비 애니메이션 가동 여부 설정]
  appSetRainAnimation(isRain);

  // H. [OLED 가상 디스플레이 글자 출력]
  document.getElementById('oled-line-1').textContent = `IN: ${simState.tempIn.toFixed(1)}C | OUT: ${simState.tempOut.toFixed(1)}C`;
  let rainLabel = isRain ? 'RAIN' : 'DRY';
  let windLabel = simState.apiOnline ? `${simState.windSpeed.toFixed(1)}m/s` : 'OFFLINE';
  document.getElementById('oled-line-2').textContent = `RAIN: ${rainLabel} | WIND: ${windLabel}`;
  document.getElementById('oled-line-3').textContent = `SG90: ${targetAngle} DEG (${percent}%)`;
  document.getElementById('oled-line-4').textContent = `MODE: ${oledStatus}`;
}

// ----------------------------------------------------
// [5. 물리 기기 그래픽 디테일 제어]
// ----------------------------------------------------
function appUpdateWindowGraphic(percent) {
  // 슬라이딩 섀시 이동
  const pane = document.getElementById('app-pane-sliding');
  const text = document.getElementById('v-window-text');
  
  if (pane) {
    // 0% -> translateX(0%), 100% -> translateX(-85%)
    const offset = -(percent / 100) * 85;
    pane.style.transform = `translateX(${offset}%)`;
  }
  if (text) {
    text.textContent = percent === 0 ? '닫힘 (0%)' : `${percent}% 열림`;
  }

  // 제어 탭의 6단계 개방도 버튼 액티브 스위치
  const btnGroup = document.getElementById('app-window-btn-group');
  if (btnGroup) {
    const buttons = btnGroup.querySelectorAll('button');
    buttons.forEach(btn => {
      btn.classList.remove('active');
      if (btn.textContent === `${percent}%` || (percent === 0 && btn.textContent === '0%')) {
        btn.classList.add('active');
      }
    });
  }
}

function appUpdateBlindSlats(state) {
  const overlay = document.getElementById('app-blinds-overlay');
  const text = document.getElementById('v-blind-text');
  
  if (overlay) {
    overlay.className = 'blinds-overlay'; // 리셋
    overlay.classList.add(`blinds-${state}`);
  }
  if (text) {
    let stateKor = '열림';
    if (state === 'half') stateKor = '절반';
    else if (state === 'closed') stateKor = '닫힘';
    text.textContent = stateKor;
  }

  // 액추에이터 블라인드 버튼 동기화
  const blindOpen = document.getElementById('app-btn-blind-open');
  const blindHalf = document.getElementById('app-btn-blind-half');
  const blindClosed = document.getElementById('app-btn-blind-closed');
  
  if (blindOpen && blindHalf && blindClosed) {
    blindOpen.classList.remove('active');
    blindHalf.classList.remove('active');
    blindClosed.classList.remove('active');
    
    if (state === 'open') blindOpen.classList.add('active');
    else if (state === 'half') blindHalf.classList.add('active');
    else if (state === 'closed') blindClosed.classList.add('active');
  }
}

function appSyncFanUI() {
  const btnOff = document.getElementById('app-btn-fan-off');
  const btnOn = document.getElementById('app-btn-fan-on');
  const text = document.getElementById('v-fan-text');
  
  if (btnOff && btnOn && text) {
    btnOff.classList.remove('active');
    btnOn.classList.remove('active');
    
    if (simState.fanActive) {
      btnOn.classList.add('active');
      text.textContent = 'ON';
      text.style.color = '#10B981';
    } else {
      btnOff.classList.add('active');
      text.textContent = 'OFF';
      text.style.color = '#64748B';
    }
  }
}

function appSetRainAnimation(active) {
  const overlay = document.getElementById('app-rain-overlay');
  if (!overlay) return;
  
  overlay.innerHTML = '';
  if (active) {
    overlay.style.display = 'block';
    // 임의의 빗방울 요소 20개 뿌리기
    for (let i = 0; i < 20; i++) {
      const drop = document.createElement('div');
      drop.className = 'raindrop';
      drop.style.left = `${Math.random() * 100}%`;
      drop.style.animationDuration = `${0.5 + Math.random() * 0.4}s`;
      drop.style.animationDelay = `${Math.random() * 0.5}s`;
      overlay.appendChild(drop);
    }
  } else {
    overlay.style.display = 'none';
  }
}


// ----------------------------------------------------
// [6. 원격 액추에이터 제어 명령 수신]
// ----------------------------------------------------
function appSetWindow(percent) {
  // 1순위 우적 감지 오버라이드 잠금
  if (simState.rainVal < 2000) {
    showToast('⚠️ 비가 감지되어 수동 개방 명령이 차단되었습니다.');
    appendLog('[SAFETY OVERRIDE] 빗물이 감지되는 중이므로 수동 개방 명령(0° 초과)이 차단되었습니다.', 'text-red');
    return;
  }
  // 3순위 강풍 감지 오버라이드 잠금
  if (simState.windSpeed >= 10.0) {
    showToast('⚠️ 강풍이 감지되어 수동 개방 명령이 차단되었습니다.');
    appendLog('[SAFETY OVERRIDE] 외부 풍속이 강풍 임계치 이상이므로 수동 개방 명령이 제한됩니다.', 'text-red');
    return;
  }

  // MANUAL 상태에서 개별 설정 각도를 갱신
  simState.manualAngle = Math.round((percent / 100) * 90);
  
  if (simState.controlMode === 'MANUAL') {
    showToast(`시뮬레이션 제어 완료: 창문 ${percent}% 설정`);
    runDecisionEngine();
  } else {
    showToast(`제어 예약: MANUAL(수동) 모드로 전환해야 적용됩니다.`);
  }
}

function appSetBlind(state) {
  simState.blindState = state;
  let stateKor = state === 'open' ? '열기' : state === 'half' ? '절반' : '닫기';
  showToast(`시뮬레이션 제어 완료: 블라인드 [${stateKor}] 설정`);
  runDecisionEngine();
}

// 프레젠테이션 수동 모션용 오버로드
function appSetBlindSilent(state) {
  simState.blindState = state;
  runDecisionEngine();
}

function appSetFan(active) {
  simState.fanActive = active;
  showToast(`시뮬레이션 제어 완료: 환기팬 [${active ? 'ON' : 'OFF'}] 설정`);
  runDecisionEngine();
}

function appToggleAutoMode() {
  const check = document.getElementById('app-toggle-auto');
  if (check) {
    simState.controlMode = check.checked ? 'AUTO' : 'MANUAL';
    showToast(`제어 모드 변경: [${check.checked ? 'AUTO 자율제어' : 'MANUAL 원격수동'}]`);
    runDecisionEngine();
  }
}


// ----------------------------------------------------
// [7. 5대 가상 시나리오 데이터 주입]
// ----------------------------------------------------
function appTriggerScenario(scenName) {
  // 모바일/데스크톱 구분 없이 시나리오 버튼 테두리 강조 리셋
  const allScenBtns = document.querySelectorAll('.btn-scenario-app');
  allScenBtns.forEach(btn => btn.style.borderColor = 'rgba(255,255,255,0.06)');
  
  let btnId = '';
  if (scenName === 'afternoon') btnId = 'btn-scen-afternoon';
  else if (scenName === 'dust') btnId = 'btn-scen-dust';
  else if (scenName === 'rain') btnId = 'btn-scen-rain';
  else if (scenName === 'outing') btnId = 'btn-scen-outing';
  else if (scenName === 'sleep') btnId = 'btn-scen-sleep';
  
  const targetBtn = document.getElementById(btnId);
  if (targetBtn) {
    targetBtn.style.borderColor = 'var(--accent-color)';
  }

  appendLog(`[SYSTEM] 가상 시나리오를 가동합니다: [${scenName.toUpperCase()}]`, 'text-cyan');

  if (scenName === 'afternoon') {
    // ☀️ 더운 오후
    simState.tempIn = 30.2;
    simState.tempOut = 26.1;
    simState.humidityIn = 55;
    simState.dust = 15;
    simState.rainVal = 4095;
    simState.windSpeed = 2.5;
    
    simState.controlMode = 'AUTO';
    simState.blindState = 'open';
    simState.fanActive = false;
    
    showToast('시나리오 주입 완료: 더운 오후 (자연 냉방 조건 충족)');
  }
  else if (scenName === 'dust') {
    // 😷 미세먼지 발생
    simState.tempIn = 26.5;
    simState.tempOut = 24.2;
    simState.humidityIn = 58;
    simState.dust = 185; // 매우 나쁨
    simState.rainVal = 4095;
    simState.windSpeed = 2.0;
    
    simState.controlMode = 'AUTO';
    simState.blindState = 'open';
    simState.fanActive = false;
    
    showToast('시나리오 주입 완료: 황사/미세먼지 농도 급증');
  }
  else if (scenName === 'rain') {
    // 🌧️ 갑작스러운 비
    simState.tempIn = 25.4;
    simState.tempOut = 22.1;
    simState.humidityIn = 88;
    simState.dust = 10;
    simState.rainVal = 800; // 비 감지
    simState.windSpeed = 1.5;
    
    // 수동모드 개방 차단 검증을 위해 MANUAL로 설정
    simState.controlMode = 'MANUAL';
    simState.manualAngle = 0;
    simState.blindState = 'open';
    simState.fanActive = false;
    
    showToast('안전 규칙 발동: 갑작스러운 비 (로컬 우적 센서 즉시 폐쇄)');
  }
  else if (scenName === 'outing') {
    // 👜 외출 모드
    simState.tempIn = 27.2;
    simState.tempOut = 28.5;
    simState.humidityIn = 60;
    simState.dust = 45;
    simState.rainVal = 4095;
    simState.windSpeed = 3.0;
    
    simState.controlMode = 'AUTO';
    simState.blindState = 'half';
    simState.fanActive = false;
    
    showToast('시나리오 주입 완료: 외출 모드 (방범 잠금 및 태양열 차단)');
  }
  else if (scenName === 'sleep') {
    // 🌙 취침 모드
    simState.tempIn = 25.8;
    simState.tempOut = 21.5;
    simState.humidityIn = 62;
    simState.dust = 20;
    simState.rainVal = 4095;
    simState.windSpeed = 2.0;
    
    simState.controlMode = 'AUTO';
    simState.blindState = 'closed';
    simState.fanActive = true;
    
    showToast('시나리오 주입 완료: 취침 모드 (미풍 유입 및 자연환기 가동)');
  }

  syncSlidersToState();
  updateSimulatorInputs();
}

function syncSlidersToState() {
  const inTempOut = document.getElementById('input-temp-out');
  const inTempIn = document.getElementById('input-temp-in');
  const inHumIn = document.getElementById('input-hum-in');
  const inWind = document.getElementById('input-wind');
  const inDust = document.getElementById('input-dust');
  const inRain = document.getElementById('input-rain');

  if (inTempOut) inTempOut.value = simState.tempOut;
  if (inTempIn) inTempIn.value = simState.tempIn;
  if (inHumIn) inHumIn.value = simState.humidityIn;
  if (inWind) inWind.value = simState.windSpeed;
  if (inDust) inDust.value = simState.dust;
  if (inRain) inRain.value = simState.rainVal;

  const check = document.getElementById('app-toggle-auto');
  if (check) check.checked = (simState.controlMode === 'AUTO');
}


// ----------------------------------------------------
// [8. AI 추천 제어 및 환경설정 연동]
// ----------------------------------------------------
function appExecuteRecommendation() {
  const actionText = document.getElementById('app-rec-action').textContent;
  
  if (actionText === '창문 40% 열기') {
    simState.controlMode = 'AUTO';
    simState.manualAngle = 36;
    showToast('AI 추천 자율 환기(창문 40% 개방)를 시작합니다.');
  } 
  else if (actionText === '창문 60% 열기') {
    simState.controlMode = 'AUTO';
    simState.manualAngle = 54;
    showToast('AI 추천 자연 냉방(창문 60% 개방)을 실행합니다.');
  }
  else if (actionText === '창문 20% 개방 & 블라인드 닫기') {
    simState.controlMode = 'AUTO';
    simState.manualAngle = 18;
    simState.blindState = 'closed';
    simState.fanActive = true;
    showToast('AI 추천 취침 환기 가동을 완료했습니다.');
  }
  else {
    simState.controlMode = 'AUTO';
    simState.manualAngle = 0;
    simState.fanActive = false;
    showToast('AI 보안 권고에 따라 창문을 즉시 폐쇄합니다.');
  }

  // 체크박스 위치 변경
  const check = document.getElementById('app-toggle-auto');
  if (check) check.checked = true;

  runDecisionEngine();
}

function appDismissRecommendation() {
  showToast('추천 자율 제어가 다음 스케줄 주기로 보류되었습니다.');
}

function appOnSettingsChange() {
  simState.settings.autovent = document.getElementById('app-set-autovent').checked;
  simState.settings.autorain = document.getElementById('app-set-autorain').checked;
  simState.settings.autodust = document.getElementById('app-set-autodust').checked;
  simState.settings.push = document.getElementById('app-set-push').checked;

  showToast('설정 사항이 기기에 안전하게 동기화되었습니다.');
}

function appOnTargetTempChange(val) {
  document.getElementById('app-target-temp-val').textContent = parseFloat(val).toFixed(1);
  simState.targetTemp = parseFloat(val);
  showToast(`목표 설정 온도: ${parseFloat(val).toFixed(1)}°C`);
  runDecisionEngine();
}


// ----------------------------------------------------
// [9. 60초 자동 시연 모드 구현 (Presentation Mode)]
// ----------------------------------------------------
let presentationTimeouts = [];
let isPresentationActive = false;

function toggleDemoPresentation() {
  if (isPresentationActive) {
    stopDemoPresentation();
  } else {
    startDemoPresentation();
  }
}

function startDemoPresentation() {
  isPresentationActive = true;
  presentationTimeouts = [];
  
  // 버튼 액티브 스타일 및 아이콘 수정
  const btn = document.getElementById('btn-demo-presentation');
  if (btn) {
    btn.textContent = '■ 시연 중지';
    btn.style.background = '#FF5A5F';
  }

  // 안내 배지 노출
  const badge = document.getElementById('presentation-badge');
  if (badge) badge.style.display = 'flex';

  appendLog('[SYSTEM] [DEMO] 60초 자동 프레젠테이션 시연 모드가 가동됩니다.', 'text-green');

  // Step 1: 초기 상태 (실외 고온, 창문 폐쇄)
  runStep(1, "1/6단계: 초기 상태 (실외 고온으로 창문 폐쇄 유지)", () => {
    simState.tempIn = 28.0;
    simState.tempOut = 29.5;
    simState.humidityIn = 60;
    simState.dust = 20;
    simState.rainVal = 4095;
    simState.windSpeed = 2.0;
    simState.controlMode = 'AUTO';
    simState.blindState = 'open';
    simState.fanActive = false;
    syncSlidersToState();
    runDecisionEngine();
  });

  // Step 2: 실외 온도 저하 (자연환기 자동 권장 트리거)
  scheduleStep(2, 3000, "2/6단계: 실외 기온 강하로 자연환기 최적 조건 트리거", () => {
    simState.tempOut = 23.0;
    syncSlidersToState();
    runDecisionEngine();
  });

  // Step 3: AI 추천 수락 및 창문 40% 개방
  scheduleStep(3, 6000, "3/6단계: AI 추천 실행으로 창문 40% 자율 개방 완료", () => {
    appExecuteRecommendation();
  });

  // Step 4: 게릴라성 호우 감지 (우적 전압 트리거)
  scheduleStep(4, 9000, "4/6단계: 우적 센서 빗물 감지 (긴급 위험 상태 주입)", () => {
    simState.rainVal = 800; // 비 감지
    syncSlidersToState();
    runDecisionEngine();
  });

  // Step 5: 안전 규칙 1순위 강제 폐쇄 및 사용자 조작 락다운
  scheduleStep(5, 12000, "5/6단계: 1순위 우적 안전 규칙 적용, 즉시 창문 강제 폐쇄 및 조작 차단", () => {
    runDecisionEngine();
  });

  // Step 6: 성과 리포트 탭으로 전환
  scheduleStep(6, 15000, "6/6단계: 자연환기로 축적된 전력 및 금액 절약 리포트 확인", () => {
    appSwitchTab('report');
  });

  // 종료 시퀀스
  scheduleStep(7, 18000, "시연 완료", () => {
    stopDemoPresentation();
    showToast("시연 프레젠테이션 시나리오가 성공적으로 종료되었습니다.");
    appSwitchTab('home');
  });
}

function runStep(num, msg, action) {
  const textSpan = document.getElementById('presentation-badge-text');
  if (textSpan) textSpan.textContent = msg;
  action();
}

function scheduleStep(num, delay, msg, action) {
  let t = setTimeout(() => {
    if (!isPresentationActive) return;
    const textSpan = document.getElementById('presentation-badge-text');
    if (textSpan) textSpan.textContent = msg;
    action();
  }, delay);
  presentationTimeouts.push(t);
}

function stopDemoPresentation() {
  isPresentationActive = false;
  presentationTimeouts.forEach(t => clearTimeout(t));
  presentationTimeouts = [];

  // 배지 숨김
  const badge = document.getElementById('presentation-badge');
  if (badge) badge.style.display = 'none';

  // 버튼 복구
  const btn = document.getElementById('btn-demo-presentation');
  if (btn) {
    btn.textContent = '▶ 60초 시연 시작';
    btn.style.background = 'linear-gradient(135deg, #FF007F 0%, #FF5A5F 100%)';
  }

  appendLog('[SYSTEM] [DEMO] 프레젠테이션 시연 모드가 사용자에 의해 종료되었습니다.', 'text-yellow');
  showToast('시연 프레젠테이션이 중단되었습니다.');
}


// ----------------------------------------------------
// [10. 로그 버퍼 출력 및 실시간 차트 그리기]
// ----------------------------------------------------
const consoleTerminal = document.getElementById('console-terminal');

function appendLog(text, colorClass = '') {
  if (!consoleTerminal) return;
  const line = document.createElement('div');
  line.className = `log-line ${colorClass}`;
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  line.textContent = `${timeStr} ${text}`;
  consoleTerminal.appendChild(line);
  consoleTerminal.scrollTop = consoleTerminal.scrollHeight;
}

function clearConsole() {
  if (consoleTerminal) {
    consoleTerminal.innerHTML = '';
    appendLog('[SYSTEM] 로그 출력 터미널 버퍼를 초기화했습니다.', 'text-muted');
  }
}

function drawChart() {
  const svg = document.getElementById('live-trend-svg');
  const pathOut = document.getElementById('chart-out-path');
  const pathIn = document.getElementById('chart-in-path');
  if (!svg) return;

  const pointsCount = chartHistory.outTemps.length;
  const startX = 40;
  const endX = 380;
  const spacingX = (endX - startX) / (pointsCount - 1);

  const getScaleY = (temp) => {
    let t = Math.max(10, Math.min(40, temp));
    return 80 - (t - 10) * (65 / 30);
  };

  let dOutStr = '';
  let dInStr = '';

  for (let i = 0; i < pointsCount; i++) {
    let x = startX + i * spacingX;
    let yOut = getScaleY(chartHistory.outTemps[i]);
    let yIn = getScaleY(chartHistory.inTemps[i]);

    if (i === 0) {
      dOutStr = `M ${x} ${yOut}`;
      dInStr = `M ${x} ${yIn}`;
    } else {
      dOutStr += ` L ${x} ${yOut}`;
      dInStr += ` L ${x} ${yIn}`;
    }
  }

  pathOut.setAttribute('d', dOutStr);
  pathIn.setAttribute('d', dInStr);
}

// 3초마다 가상 데이터베이스 패킷 발송 로그 생성
setInterval(() => {
  const appContainer = document.getElementById('demo-app-container');
  if (appContainer && appContainer.style.display === 'block') {
    simState.heartbeatCount++;
    chartHistory.outTemps.push(simState.tempOut);
    chartHistory.inTemps.push(simState.tempIn);

    if (chartHistory.outTemps.length > 15) {
      chartHistory.outTemps.shift();
      chartHistory.inTemps.shift();
    }

    drawChart();

    if (simState.heartbeatCount % 2 === 0) {
      let stateString = `InTemp=${simState.tempIn.toFixed(1)}°C, OutTemp=${simState.tempOut.toFixed(1)}°C, Rain=${simState.rainVal}, PM2.5=${simState.dust}, SG90_Angle=${simState.currentAngle}°`;
      appendLog(`[SIMULATOR] Firebase DB 업로드 (/devices/eco_win_01): ${stateString}`, 'text-muted');
    }
  }
}, 3000);


// ----------------------------------------------------
// [11. ESG / 에너지 계산기 (Landing page component)]
// ----------------------------------------------------
function calculateEsg() {
  const hours = parseFloat(document.getElementById('calc-hours').value) || 6;
  const replace = parseFloat(document.getElementById('calc-replace').value) || 2;

  if (replace > hours) {
    alert("자연환기 대체 시간은 하루 에어컨 사용 시간보다 클 수 없습니다.");
    return;
  }

  const ratio = Math.min(100, (replace / hours) * 100);
  const monthlyKwh = replace * 0.6 * 30;
  const annualCarbon = monthlyKwh * 3 * 0.4781;

  document.getElementById('res-percent').textContent = `${ratio.toFixed(1)}%`;
  document.getElementById('res-power').textContent = `${monthlyKwh.toFixed(1)} kWh`;
  document.getElementById('res-carbon').textContent = `연간 약 ${annualCarbon.toFixed(1)} kg CO₂ 저감`;

  appendLog(`[SIMULATOR] 가상 ESG 절감 비율 예측: ${ratio.toFixed(1)}% (월 ${monthlyKwh.toFixed(1)}kWh 저감)`, 'text-cyan');
}


// ----------------------------------------------------
// [12. 토스트 알림창 서비스]
// ----------------------------------------------------
function showToast(message) {
  const toast = document.getElementById('app-toast');
  if (toast) {
    toast.textContent = message;
    toast.classList.add('show');
    
    setTimeout(() => {
      toast.classList.remove('show');
    }, 2200);
  }
}


// 페이지 로드 시 기본 초기화 실행
window.addEventListener('DOMContentLoaded', () => {
  updateSimulatorInputs();
  drawChart();
});
