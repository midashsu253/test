// DOM元素 - 通用
const cameraElement = document.getElementById('camera');
const photoCanvas = document.getElementById('photo-canvas');
const photoPreview = document.getElementById('photo-preview');
const resolutionElement = document.getElementById('resolution');

// DOM元素 - 標籤頁
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// DOM元素 - 相機控制
const captureBtn = document.getElementById('capture-btn');
const importBtn = document.getElementById('import-btn');
const fileInput = document.getElementById('file-input');
const switchCameraBtn = document.getElementById('switch-camera-btn');

// DOM元素 - 編輯控制
const editContainer = document.querySelector('.edit-container');
const selectAreaBtn = document.getElementById('select-area-btn');
const resetBtn = document.getElementById('reset-btn');

// DOM元素 - 分類表單
const classificationForm = document.querySelector('.classification-form');
const subjectSelect = document.getElementById('subject');
const questionTypeSelect = document.getElementById('question-type');
const errorReasonSelect = document.getElementById('error-reason');
const notesTextarea = document.getElementById('notes');
const saveQuestionBtn = document.getElementById('save-question-btn');
const cancelBtn = document.getElementById('cancel-btn');

// DOM元素 - 錯題集
const filterSubject = document.getElementById('filter-subject');
const filterType = document.getElementById('filter-type');
const filterReason = document.getElementById('filter-reason');
const questionsContainer = document.querySelector('.questions-container');
const noQuestionsMessage = document.querySelector('.no-questions');

// DOM元素 - 模態框
const questionModal = document.getElementById('question-modal');
const modalClose = document.querySelector('.close');
const modalImage = document.getElementById('modal-image');
const modalSubject = document.getElementById('modal-subject');
const modalType = document.getElementById('modal-type');
const modalReason = document.getElementById('modal-reason');
const modalNotes = document.getElementById('modal-notes');
const editQuestionBtn = document.getElementById('edit-question-btn');
const deleteQuestionBtn = document.getElementById('delete-question-btn');

// 全局變量
let stream = null;
let facingMode = 'environment'; // 'environment'為後置相機，'user'為前置相機
let originalImage = null;
let croppedImage = null;
let selectionArea = null;
let isDragging = false;
let isResizing = false;
let currentResizeHandle = null;
let startX, startY, startWidth, startHeight, startLeft, startTop;
let questions = [];
let currentQuestionIndex = -1;

// 初始化應用
async function initApp() {
    try {
        // 從本地存儲加載錯題集
        loadQuestions();
        
        // 初始化標籤頁
        initTabs();
        
        // 初始化相機
        await startCamera();
        
        // 設置事件監聽器
        setupEventListeners();
        
        // 渲染錯題集
        renderQuestions();
    } catch (error) {
        console.error('初始化應用失敗:', error);
        alert('初始化應用時發生錯誤。請確保您已授予相機權限，並使用支援的瀏覽器。');
    }
}

// 初始化標籤頁
function initTabs() {
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // 移除所有標籤頁按鈕的活動狀態
            tabBtns.forEach(b => b.classList.remove('active'));
            
            // 添加當前按鈕的活動狀態
            btn.classList.add('active');
            
            // 隱藏所有標籤頁內容
            tabContents.forEach(content => content.style.display = 'none');
            
            // 顯示對應的標籤頁內容
            const tabId = btn.dataset.tab;
            document.getElementById(`${tabId}-tab`).style.display = 'block';
        });
    });
}

// 啟動相機
async function startCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }

    const constraints = {
        video: {
            facingMode: facingMode,
            width: { ideal: 1920 },
            height: { ideal: 1080 }
        }
    };

    try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        cameraElement.srcObject = stream;
        
        // 等待視頻元素加載
        await new Promise(resolve => {
            cameraElement.onloadedmetadata = () => {
                resolve();
            };
        });
        
        // 設置canvas尺寸與視頻相同
        const videoSettings = stream.getVideoTracks()[0].getSettings();
        photoCanvas.width = videoSettings.width || cameraElement.videoWidth;
        photoCanvas.height = videoSettings.height || cameraElement.videoHeight;
        
        // 顯示解析度信息
        updateResolutionInfo(photoCanvas.width, photoCanvas.height);
    } catch (error) {
        console.error('啟動相機失敗:', error);
        throw error;
    }
}

// 設置事件監聽器
function setupEventListeners() {
    // 相機控制
    captureBtn.addEventListener('click', capturePhoto);
    importBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', importPhoto);
    switchCameraBtn.addEventListener('click', switchCamera);
    
    // 編輯控制
    selectAreaBtn.addEventListener('click', toggleSelectionArea);
    resetBtn.addEventListener('click', resetPhoto);
    
    // 分類表單
    saveQuestionBtn.addEventListener('click', saveQuestion);
    cancelBtn.addEventListener('click', cancelEdit);
    
    // 錯題集過濾器
    filterSubject.addEventListener('change', filterQuestions);
    filterType.addEventListener('change', filterQuestions);
    filterReason.addEventListener('change', filterQuestions);
    
    // 模態框
    modalClose.addEventListener('click', closeModal);
    editQuestionBtn.addEventListener('click', editQuestion);
    deleteQuestionBtn.addEventListener('click', deleteQuestion);
    
    // 點擊模態框外部關閉
    window.addEventListener('click', (e) => {
        if (e.target === questionModal) {
            closeModal();
        }
    });
}

// 拍照
function capturePhoto() {
    const context = photoCanvas.getContext('2d');
    
    // 在canvas上繪製當前視頻幀
    context.drawImage(cameraElement, 0, 0, photoCanvas.width, photoCanvas.height);
    
    // 將canvas轉換為圖像URL
    originalImage = photoCanvas.toDataURL('image/jpeg', 1.0);
    croppedImage = null;
    
    // 顯示預覽
    photoPreview.src = originalImage;
    
    // 顯示編輯容器
    editContainer.style.display = 'block';
    classificationForm.style.display = 'none';
    
    // 移除任何現有的選擇區域
    removeSelectionArea();
    
    // 更新解析度信息
    const img = new Image();
    img.src = originalImage;
    img.onload = function() {
        updateResolutionInfo(img.width, img.height);
    };
}

// 從相冊匯入照片
function importPhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        originalImage = event.target.result;
        croppedImage = null;
        
        // 顯示預覽
        photoPreview.src = originalImage;
        
        // 顯示編輯容器
        editContainer.style.display = 'block';
        classificationForm.style.display = 'none';
        
        // 移除任何現有的選擇區域
        removeSelectionArea();
        
        // 更新解析度信息
        const img = new Image();
        img.src = originalImage;
        img.onload = function() {
            updateResolutionInfo(img.width, img.height);
        };
    };
    reader.readAsDataURL(file);
    
    // 重置文件輸入，以便可以再次選擇相同的文件
    fileInput.value = '';
}

// 切換相機
async function switchCamera() {
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    await startCamera();
}

// 切換選擇區域工具
function toggleSelectionArea() {
    if (selectionArea) {
        removeSelectionArea();
        return;
    }
    
    if (!photoPreview.src || photoPreview.style.display === 'none') {
        alert('請先拍攝或匯入照片');
        return;
    }
    
    createSelectionArea();
}

// 創建選擇區域
function createSelectionArea() {
    const previewContainer = photoPreview.parentElement;
    
    // 創建選擇區域元素
    selectionArea = document.createElement('div');
    selectionArea.className = 'selection-area';
    
    // 設置初始選擇區域大小（預設為圖片的80%）
    const initialWidth = photoPreview.offsetWidth * 0.8;
    const initialHeight = photoPreview.offsetHeight * 0.8;
    
    // 設置選擇區域位置和大小
    selectionArea.style.width = `${initialWidth}px`;
    selectionArea.style.height = `${initialHeight}px`;
    selectionArea.style.left = `${(photoPreview.offsetWidth - initialWidth) / 2}px`;
    selectionArea.style.top = `${(photoPreview.offsetHeight - initialHeight) / 2}px`;
    
    // 添加調整大小的控制點
    const positions = ['nw', 'ne', 'sw', 'se'];
    positions.forEach(pos => {
        const handle = document.createElement('div');
        handle.className = `resize-handle ${pos}`;
        handle.dataset.position = pos;
        selectionArea.appendChild(handle);
    });
    
    // 將選擇區域添加到預覽容器
    previewContainer.style.position = 'relative';
    previewContainer.appendChild(selectionArea);
    
    // 添加事件監聽器
    selectionArea.addEventListener('mousedown', startDrag);
    selectionArea.addEventListener('touchstart', startDrag, { passive: false });
    
    document.addEventListener('mousemove', drag);
    document.addEventListener('touchmove', drag, { passive: false });
    
    document.addEventListener('mouseup', stopDrag);
    document.addEventListener('touchend', stopDrag);
    
    // 顯示分類表單
    classificationForm.style.display = 'block';
}

// 開始拖動或調整大小
function startDrag(e) {
    e.preventDefault();
    
    // 檢查是否點擊了調整大小的控制點
    if (e.target.classList.contains('resize-handle')) {
        isResizing = true;
        currentResizeHandle = e.target.dataset.position;
    } else {
        isDragging = true;
    }
    
    // 獲取起始位置
    const event = e.touches ? e.touches[0] : e;
    startX = event.clientX;
    startY = event.clientY;
    
    // 獲取選擇區域的初始位置和大小
    const rect = selectionArea.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    startWidth = rect.width;
    startHeight = rect.height;
}

// 拖動或調整大小
function drag(e) {
    if (!isDragging && !isResizing) return;
    
    e.preventDefault();
    
    const event = e.touches ? e.touches[0] : e;
    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;
    
    const previewRect = photoPreview.getBoundingClientRect();
    
    if (isDragging) {
        // 計算新位置
        let newLeft = startLeft + deltaX - previewRect.left;
        let newTop = startTop + deltaY - previewRect.top;
        
        // 限制在圖片範圍內
        newLeft = Math.max(0, Math.min(newLeft, previewRect.width - startWidth));
        newTop = Math.max(0, Math.min(newTop, previewRect.height - startHeight));
        
        // 更新位置
        selectionArea.style.left = `${newLeft}px`;
        selectionArea.style.top = `${newTop}px`;
    } else if (isResizing) {
        // 根據不同的控制點調整大小
        let newWidth = startWidth;
        let newHeight = startHeight;
        let newLeft = startLeft - previewRect.left;
        let newTop = startTop - previewRect.top;
        
        switch (currentResizeHandle) {
            case 'nw': // 左上
                newWidth = startWidth - deltaX;
                newHeight = startHeight - deltaY;
                newLeft = startLeft + deltaX - previewRect.left;
                newTop = startTop + deltaY - previewRect.top;
                break;
            case 'ne': // 右上
                newWidth = startWidth + deltaX;
                newHeight = startHeight - deltaY;
                newTop = startTop + deltaY - previewRect.top;
                break;
            case 'sw': // 左下
                newWidth = startWidth - deltaX;
                newHeight = startHeight + deltaY;
                newLeft = startLeft + deltaX - previewRect.left;
                break;
            case 'se': // 右下
                newWidth = startWidth + deltaX;
                newHeight = startHeight + deltaY;
                break;
        }
        
        // 確保最小尺寸
        newWidth = Math.max(50, newWidth);
        newHeight = Math.max(50, newHeight);
        
        // 限制在圖片範圍內
        if (newLeft < 0) {
            newWidth += newLeft;
            newLeft = 0;
        }
        if (newTop < 0) {
            newHeight += newTop;
            newTop = 0;
        }
        if (newLeft + newWidth > previewRect.width) {
            newWidth = previewRect.width - newLeft;
        }
        if (newTop + newHeight > previewRect.height) {
            newHeight = previewRect.height - newTop;
        }
        
        // 更新位置和大小
        selectionArea.style.width = `${newWidth}px`;
        selectionArea.style.height = `${newHeight}px`;
        selectionArea.style.left = `${newLeft}px`;
        selectionArea.style.top = `${newTop}px`;
    }
}

// 停止拖動或調整大小
function stopDrag() {
    isDragging = false;
    isResizing = false;
    currentResizeHandle = null;
}

// 移除選擇區域
function removeSelectionArea() {
    if (selectionArea && selectionArea.parentElement) {
        selectionArea.parentElement.removeChild(selectionArea);
        selectionArea = null;
    }
}

// 裁切選擇區域
function cropSelectedArea() {
    if (!selectionArea || !photoPreview.src) return null;
    
    // 創建一個新的canvas用於處理裁切圖像
    const cropCanvas = document.createElement('canvas');
    const ctx = cropCanvas.getContext('2d');
    
    // 創建一個臨時圖像以獲取原始尺寸
    const img = new Image();
    img.src = originalImage;
    
    // 獲取選擇區域相對於預覽圖像的比例
    const previewWidth = photoPreview.offsetWidth;
    const previewHeight = photoPreview.offsetHeight;
    
    // 獲取選擇區域的位置和大小
    const cropLeft = parseInt(selectionArea.style.left) / previewWidth;
    const cropTop = parseInt(selectionArea.style.top) / previewHeight;
    const cropWidth = parseInt(selectionArea.style.width) / previewWidth;
    const cropHeight = parseInt(selectionArea.style.height) / previewHeight;
    
    // 計算實際裁切區域（相對於原始圖像）
    const actualCropX = cropLeft * img.width;
    const actualCropY = cropTop * img.height;
    const actualCropWidth = cropWidth * img.width;
    const actualCropHeight = cropHeight * img.height;
    
    // 設置canvas尺寸為裁切後的尺寸
    cropCanvas.width = actualCropWidth;
    cropCanvas.height = actualCropHeight;
    
    // 繪製裁切後的圖像
    ctx.drawImage(img, actualCropX, actualCropY, actualCropWidth, actualCropHeight, 0, 0, actualCropWidth, actualCropHeight);
    
    // 返回裁切後的圖像URL
    return cropCanvas.toDataURL('image/jpeg', 1.0);
}

// 保存錯題
function saveQuestion() {
    // 檢查必填字段
    if (!subjectSelect.value || !questionTypeSelect.value || !errorReasonSelect.value) {
        alert('請填寫所有必填字段');
        return;
    }
    
    // 裁切選擇區域
    croppedImage = cropSelectedArea();
    if (!croppedImage) {
        alert('請先框選錯題區域');
        return;
    }
    
    // 獲取分類信息
    const subject = subjectSelect.value;
    const questionType = questionTypeSelect.value;
    const errorReason = errorReasonSelect.value;
    const notes = notesTextarea.value;
    
    // 創建錯題對象
    const question = {
        id: Date.now().toString(),
        image: croppedImage,
        subject: subject,
        questionType: questionType,
        errorReason: errorReason,
        notes: notes,
        date: new Date().toISOString()
    };
    
    // 如果是編輯模式，更新現有錯題
    if (currentQuestionIndex !== -1) {
        questions[currentQuestionIndex] = question;
        currentQuestionIndex = -1;
    } else {
        // 否則添加新錯題
        questions.push(question);
    }
    
    // 保存到本地存儲
    saveQuestions();
    
    // 重置表單
    resetForm();
    
    // 重置照片
    resetPhoto();
    
    // 渲染錯題集
    renderQuestions();
    
    // 顯示成功消息
    alert('錯題已保存');
}

// 取消編輯
function cancelEdit() {
    // 重置表單
    resetForm();
    
    // 隱藏分類表單
    classificationForm.style.display = 'none';
    
    // 移除選擇區域
    removeSelectionArea();
    
    // 重置當前問題索引
    currentQuestionIndex = -1;
}

// 重置表單
function resetForm() {
    subjectSelect.value = '';
    questionTypeSelect.value = '';
    errorReasonSelect.value = '';
    notesTextarea.value = '';
}

// 重設照片
function resetPhoto() {
    // 隱藏編輯容器
    editContainer.style.display = 'none';
    
    // 隱藏分類表單
    classificationForm.style.display = 'none';
    
    // 移除選擇區域
    removeSelectionArea();
    
    // 重置圖像
    originalImage = null;
    croppedImage = null;
    photoPreview.src = '';
    
    // 重置解析度信息
    updateResolutionInfo(0, 0);
    
    // 重置當前問題索引
    currentQuestionIndex = -1;
}

// 更新解析度信息
function updateResolutionInfo(width, height) {
    resolutionElement.textContent = width && height ? `${width} x ${height}` : '-';
}

// 保存錯題集到本地存儲
function saveQuestions() {
    localStorage.setItem('errorQuestions', JSON.stringify(questions));
}

// 從本地存儲加載錯題集
function loadQuestions() {
    const savedQuestions = localStorage.getItem('errorQuestions');
    if (savedQuestions) {
        questions = JSON.parse(savedQuestions);
    }
}

// 渲染錯題集
function renderQuestions(filteredQuestions = null) {
    // 使用過濾後的錯題集或所有錯題
    const displayQuestions = filteredQuestions || questions;
    
    // 清空容器
    questionsContainer.innerHTML = '';
    
    // 如果沒有錯題，顯示提示信息
    if (displayQuestions.length === 0) {
        questionsContainer.innerHTML = `
            <div class="no-questions" style="text-align: center; padding: 20px;">
                <p>尚未添加任何錯題。</p>
            </div>
        `;
        return;
    }
    
    // 渲染每個錯題卡片
    displayQuestions.forEach((question, index) => {
        // 獲取可讀的分類名稱
        const subjectText = getSubjectText(question.subject);
        const typeText = getQuestionTypeText(question.questionType);
        const reasonText = getErrorReasonText(question.errorReason);
        
        // 創建錯題卡片
        const card = document.createElement('div');
        card.className = 'question-card';
        card.dataset.index = index;
        card.innerHTML = `
            <img class="question-image" src="${question.image}" alt="錯題圖片">
            <div class="question-info">
                <h3>${subjectText}</h3>
                <div class="question-tags">
                    <span class="tag subject">${subjectText}</span>
                    <span class="tag type">${typeText}</span>
                    <span class="tag reason">${reasonText}</span>
                </div>
            </div>
        `;
        
        // 添加點擊事件以查看詳情
        card.addEventListener('click', () => {
            openQuestionModal(question, displayQuestions.indexOf(question));
        });
        
        // 添加到容器
        questionsContainer.appendChild(card);
    });
}

// 過濾錯題集
function filterQuestions() {
    const subject = filterSubject.value;
    const type = filterType.value;
    const reason = filterReason.value;
    
    // 應用過濾器
    const filteredQuestions = questions.filter(question => {
        const subjectMatch = subject === 'all' || question.subject === subject;
        const typeMatch = type === 'all' || question.questionType === type;
        const reasonMatch = reason === 'all' || question.errorReason === reason;
        
        return subjectMatch && typeMatch && reasonMatch;
    });
    
    // 渲染過濾後的錯題集
    renderQuestions(filteredQuestions);
}

// 打開錯題詳情模態框
function openQuestionModal(question, index) {
    // 設置模態框內容
    modalImage.src = question.image;
    modalSubject.textContent = getSubjectText(question.subject);
    modalType.textContent = getQuestionTypeText(question.questionType);
    modalReason.textContent = getErrorReasonText(question.errorReason);
    modalNotes.textContent = question.notes || '無筆記';
    
    // 存儲當前查看的錯題索引
    currentQuestionIndex = questions.indexOf(question);
    
    // 顯示模態框
    questionModal.style.display = 'block';
}

// 關閉模態框
function closeModal() {
    questionModal.style.display = 'none';
}

// 編輯錯題
function editQuestion() {
    if (currentQuestionIndex === -1) return;
    
    // 獲取當前錯題
    const question = questions[currentQuestionIndex];
    
    // 切換到拍攝/匯入標籤頁
    tabBtns[0].click();
    
    // 設置表單值
    subjectSelect.value = question.subject;
    questionTypeSelect.value = question.questionType;
    errorReasonSelect.value = question.errorReason;
    notesTextarea.value = question.notes || '';
    
    // 顯示圖像
    originalImage = question.image;
    photoPreview.src = question.image;
    
    // 顯示編輯容器和分類表單
    editContainer.style.display = 'block';
    classificationForm.style.display = 'block';
    
    // 創建選擇區域
    createSelectionArea();
    
    // 關閉模態框
    closeModal();
}

// 刪除錯題
function deleteQuestion() {
    if (currentQuestionIndex === -1) return;
    
    // 確認刪除
    if (confirm('確定要刪除這個錯題嗎？')) {
        // 從數組中移除
        questions.splice(currentQuestionIndex, 1);
        
        // 保存到本地存儲
        saveQuestions();
        
        // 重新渲染錯題集
        renderQuestions();
        
        // 關閉模態框
        closeModal();
        
        // 重置當前問題索引
        currentQuestionIndex = -1;
    }
}

// 獲取科目文本
function getSubjectText(value) {
    const subjects = {
        'chinese': '國文',
        'english': '英文',
        'math': '數學',
        'science': '自然',
        'social': '社會',
        'other': '其他'
    };
    return subjects[value] || value;
}

// 獲取題型文本
function getQuestionTypeText(value) {
    const types = {
        'true-false': '是非題',
        'multiple-choice': '選擇題',
        'short-answer': '簡答題',
        'essay': '申論題',
        'calculation': '計算題',
        'other': '其他'
    };
    return types[value] || value;
}

// 獲取錯誤原因文本
function getErrorReasonText(value) {
    const reasons = {
        'dont-know': '此題不會',
        'calculation-error': '計算錯誤',
        'concept-error': '觀念錯誤',
        'careless': '粗心',
        'other': '其他'
    };
    return reasons[value] || value;
}

// 當頁面加載完成時初始化應用
window.addEventListener('DOMContentLoaded', initApp);