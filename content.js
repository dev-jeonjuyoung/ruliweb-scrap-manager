// 전역 변수 선언
let deletedIds = [];    
let btnScan, btnDelete, statusText; 

/**
 * 1. 초기 UI 세팅
 */
function initUI() {
    const btnContainer = document.querySelector('.msg_btn_container');
    if (!btnContainer) return;

    btnScan = document.createElement('button');
    btnScan.innerText = "🔍 실시간 탐색 시작 (0.2초 지연)";
    btnScan.className = "btn_default btn_ruli_dark col_1";
    btnScan.style.marginLeft = "10px";
    btnScan.style.width = "auto";
    btnScan.onclick = startScan;

    btnDelete = document.createElement('button');
    btnDelete.className = "btn_default btn_red col_1";
    btnDelete.style.marginLeft = "10px";
    btnDelete.style.width = "auto";
    btnDelete.style.display = "none"; 
    btnDelete.onclick = executeDelete;

    statusText = document.createElement('span');
    statusText.style.marginLeft = "15px";
    statusText.style.fontWeight = "bold";

    btnContainer.appendChild(btnScan);
    btnContainer.appendChild(btnDelete);
    btnContainer.appendChild(statusText);
}

/**
 * 2. 실시간 색상 피드백 및 에러 분류 탐색 로직
 */
async function startScan() {
    btnScan.disabled = true;
    btnDelete.style.display = "none";
    deletedIds = [];

    const items = document.querySelectorAll('.card .list_item.row');
    if (items.length === 0) {
        statusText.innerText = "게시물이 없습니다.";
        btnScan.disabled = false;
        return;
    }

    let allScraps = [];
    items.forEach(item => {
        const aTag = item.querySelector('a');
        const checkbox = item.querySelector('input.del_list');
        if (aTag && checkbox) {
            // [CORS 에러 방지] http -> https 변환 및 모바일 주소를 PC 주소로 강제 변환
            let secureUrl = aTag.href.replace(/^http:\/\//i, 'https://');
            secureUrl = secureUrl.replace('//m.ruliweb.com', '//bbs.ruliweb.com');

            allScraps.push({ 
                id: checkbox.value, 
                url: secureUrl, 
                element: item 
            });
            
            // [시각화 1] 탐색 시작 전 모두 '대기 중(노란색)'
            item.style.backgroundColor = 'rgba(255, 193, 7, 0.15)'; 
            item.style.transition = 'background-color 0.3s'; 
        }
    });

    let errorCount = 0; // 확인 불가 게시물 카운트

    for (let i = 0; i < allScraps.length; i++) {
        const scrap = allScraps[i];
        statusText.innerText = `[탐색 중] ${i + 1} / ${allScraps.length} 번째 확인 중...`;
        
        try {
            const res = await fetch(scrap.url);
            
            if (res.status === 404) {
                // 완전히 삭제되어 페이지가 없는 경우 (빨간색)
                markAsDeleted(scrap);
            } else if (res.ok) {
                // 정상적으로 통신이 완료된 경우 (상태 코드 200번대)
                const html = await res.text();
                
                if (html.includes('삭제된 게시물입니다') || html.includes('존재하지 않는 게시물')) {
                    markAsDeleted(scrap); // 글 내용이 지워진 경우 (빨간색)
                } else {
                    markAsChecked(scrap); // 정상 게시물 (초록색)
                }
            } else {
                // 404도 아니고 200(정상)도 아닌 서버 에러 등 (회색)
                markAsUnknown(scrap);
                errorCount++;
            }
        } catch (e) {
            console.error(`게시물 확인 실패 (${scrap.url}):`, e);
            // 통신 에러, CORS 차단 등으로 확인 불가 (회색)
            markAsUnknown(scrap);
            errorCount++;
        }
        
        await delay(400); 
    }

    // 탐색 완료 후 UI 업데이트
    btnScan.innerText = "🔄 다시 탐색";
    btnScan.disabled = false;

    let completeMsg = `[탐색 완료] 삭제된 게시물 ${deletedIds.length}건 발견.`;
    if (errorCount > 0) {
        completeMsg += ` (확인 불가: ${errorCount}건)`;
    }

    if (deletedIds.length > 0) {
        btnDelete.style.display = "inline-block";
        btnDelete.innerText = `🗑️ 삭제된 게시물 ${deletedIds.length}개 즉시 삭제`;
    }
    
    statusText.innerText = completeMsg;
}

/**
 * 3. 상태별 시각화 함수들
 */
function markAsDeleted(scrap) {
    deletedIds.push(scrap.id);
    scrap.element.style.backgroundColor = 'rgba(244, 67, 54, 0.15)'; // 빨간색
}

function markAsChecked(scrap) {
    scrap.element.style.backgroundColor = 'rgba(76, 175, 80, 0.15)'; // 초록색
}

function markAsUnknown(scrap) {
    scrap.element.style.backgroundColor = 'rgba(158, 158, 158, 0.3)'; // 회색 (확인 불가)
}

/**
 * 4. 일괄 삭제 API 직접 호출
 */
async function executeDelete() {
    if (deletedIds.length === 0) return;
    
    if (!confirm(`정말로 ${deletedIds.length}건의 삭제된 게시물을 스크랩에서 지우시겠습니까?`)) return;

    btnDelete.disabled = true;
    statusText.innerText = `[정리 중] 삭제하는 중입니다...`;
    
    const formData = new URLSearchParams();
    formData.append('del_list', JSON.stringify(deletedIds));

    try {
        await fetch('https://api.ruliweb.com/procDeleteMypiScrap', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
            },
            body: formData,
            credentials: 'include' 
        });

        statusText.innerText = "삭제가 완료되었습니다! 페이지를 새로고침합니다.";
        setTimeout(() => { window.location.reload(); }, 1000);

    } catch (e) {
        console.error("삭제 API 호출 실패:", e);
        statusText.innerText = "삭제 중 오류가 발생했습니다. 개발자 도구를 확인해주세요.";
        btnDelete.disabled = false;
    }
}

/**
 * 5. 딜레이(대기) 함수
 */
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// 스크립트 실행 시작점
initUI();