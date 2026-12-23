const STORAGE_KEY = "lab-personnel-system-v1";
const initialData = { employees: [], attendance: [], movements: [] };
let data = loadData();
let activeView = "dashboard";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function loadData() {
  try {
    return { ...initialData, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return structuredClone(initialData);
  }
}
function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    toast("تعذر حفظ البيانات في المتصفح");
    return false;
  }
}
function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}
function nowTime() {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("ar", { year: "numeric", month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));
}
function employeeById(id) {
  return data.employees.find(employee => employee.id === id);
}
function activeEmployees() {
  return data.employees.filter(employee => employee.status === "نشط");
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2400);
}

function card(value, label, detail = "", accent = false) {
  return `<div class="card ${accent ? "accent" : ""}">
    <span class="label">${escapeHtml(label)}</span>
    <strong class="value">${escapeHtml(value)}</strong>
    <span class="detail">${escapeHtml(detail)}</span>
  </div>`;
}
function statusBadge(value) {
  const cls = value === "غائب" ? "absent" : value === "إجازة" || value === "متوقف" ? "excused" : value === "خروج" ? "خروج" : value === "دخول" ? "دخول" : "";
  return `<span class="badge ${cls}">${escapeHtml(value)}</span>`;
}
function emptyRow(colspan, text) {
  return `<tr><td colspan="${colspan}" class="empty">${escapeHtml(text)}</td></tr>`;
}

function render() {
  const titles = {
    dashboard: "لوحة المتابعة",
    employees: "سجل العاملين",
    attendance: "الحضور والغياب",
    movements: "الدخول والخروج",
    reports: "التقارير",
    backup: "النسخ والبيانات"
  };
  $("#page-title").textContent = titles[activeView];
  const renderers = { dashboard: renderDashboard, employees: renderEmployees, attendance: renderAttendance, movements: renderMovements, reports: renderReports, backup: renderBackup };
  renderers[activeView]();
}

function renderDashboard() {
  const date = today();
  const active = activeEmployees();
  const attendance = data.attendance.filter(row => row.date === date);
  const present = attendance.filter(row => row.status === "حاضر").length;
  const absent = attendance.filter(row => row.status === "غائب").length;
  const movements = data.movements.filter(row => row.date === date);
  const entries = movements.filter(row => row.direction === "دخول").length;
  const exits = movements.filter(row => row.direction === "خروج").length;
  $("#app").innerHTML = `
    <div class="cards">
      ${card(active.length, "إجمالي العاملين النشطين", "بنتيجة الوردية")}
      ${card(present, "حاضرون اليوم", `${formatDate(date)}`, true)}
      ${card(absent, "غائبون اليوم", "حسب سجل اليوم")}
      ${card(`${entries} / ${exits}`, "دخول / خروج", "حركات اليوم")}
    </div>
    <section class="panel">
      <div class="panel-header">
        <h2>حالة الوردية اليوم</h2>
        <button class="secondary" data-nav="attendance">فتح سجل الحضور</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>الوردية</th><th>العدد النشط</th><th>حاضر</th><th>غائب</th><th>إجازة</th></tr></thead>
        <tbody>${["نهاري", "ليلي"].map(shift => {
          const shiftEmployees = active.filter(e => e.shift === shift);
          const ids = new Set(shiftEmployees.map(e => e.id));
          const rows = attendance.filter(a => ids.has(a.employeeId));
          return `<tr><td>${shift}</td><td>${shiftEmployees.length}</td><td>${rows.filter(r => r.status === "حاضر").length}</td><td>${rows.filter(r => r.status === "غائب").length}</td><td>${rows.filter(r => r.status === "إجازة").length}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
    </section>
    <section class="panel">
      <div class="panel-header"><h2>آخر حركات الدخول والخروج</h2><button class="secondary" data-nav="movements">عرض الكل</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>العامل</th><th>الوردية</th><th>الحركة</th><th>التاريخ والوقت</th><th>ملاحظة</th></tr></thead>
        <tbody>${movements.sort((a,b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)).slice(0, 8).map(row => {
          const employee = employeeById(row.employeeId);
          return `<tr><td>${employee ? escapeHtml(employee.name) : "عامل محذوف"}</td><td>${employee ? escapeHtml(employee.shift) : "—"}</td><td>${statusBadge(row.direction)}</td><td>${formatDate(row.date)} - ${escapeHtml(row.time)}</td><td>${escapeHtml(row.note || "—")}</td></tr>`;
        }).join("") || emptyRow(5, "لا توجد حركات مسجلة اليوم")}</tbody>
      </table></div>
    </section>`;
}

function renderEmployees() {
  $("#app").innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <h2>قائمة العاملين</h2>
        <div class="toolbar">
          <input id="employee-search" placeholder="بحث بالاسم أو الهوية">
          <select id="shift-filter"><option value="">جميع الورديات</option><option>نهاري</option><option>ليلي</option></select>
          <button class="primary" id="add-employee">+ إضافة عامل</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>الاسم</th><th>رقم الهوية</th><th>الوظيفة</th><th>المهارات</th><th>القسم</th><th>الوردية</th><th>الحالة</th><th>تاريخ التعيين</th><th>إجراءات</th></tr></thead>
        <tbody id="employee-table"></tbody>
      </table></div>
    </section>`;
  refreshEmployeeTable();
  $("#add-employee").addEventListener("click", () => openEmployeeDialog());
  $("#employee-search").addEventListener("input", refreshEmployeeTable);
  $("#shift-filter").addEventListener("change", refreshEmployeeTable);
}
function refreshEmployeeTable() {
  const search = ($("#employee-search")?.value || "").trim().toLowerCase();
  const shift = $("#shift-filter")?.value || "";
  const employees = data.employees.filter(e =>
    (!shift || e.shift === shift) &&
    (!search || e.name.toLowerCase().includes(search) || e.nationalId.includes(search))
  );
  $("#employee-table").innerHTML = employees.map(e => `<tr>
    <td><strong>${escapeHtml(e.name)}</strong><br><small>${escapeHtml(e.phone || "—")}</small></td>
    <td>${escapeHtml(e.nationalId)}</td><td>${escapeHtml(e.jobTitle)}</td><td>${escapeHtml(e.skills || "—")}</td><td>${escapeHtml(e.department)}</td>
    <td>${escapeHtml(e.shift)}</td><td>${statusBadge(e.status)}</td><td>${formatDate(e.hireDate)}</td>
    <td><div class="actions">
      <button class="icon-btn" title="تعديل" data-edit-employee="${e.id}">✎</button>
      <button class="icon-btn" title="حذف" data-delete-employee="${e.id}">🗑</button>
    </div></td>
  </tr>`).join("") || emptyRow(9, "لا يوجد عاملون مطابقون للبحث");
}

function renderAttendance() {
  const date = today();
  $("#app").innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <h2>تسجيل الحضور اليومي</h2>
        <div class="toolbar">
          <input id="attendance-date" type="date" value="${date}">
          <select id="attendance-shift"><option value="">جميع الورديات</option><option>نهاري</option><option>ليلي</option></select>
          <button class="primary" id="save-attendance">حفظ الحضور</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>العامل</th><th>رقم الهوية</th><th>الوردية</th><th>حالة اليوم</th><th>ملاحظة</th></tr></thead>
        <tbody id="attendance-table"></tbody>
      </table></div>
    </section>`;
  refreshAttendanceTable();
  $("#attendance-date").addEventListener("change", refreshAttendanceTable);
  $("#attendance-shift").addEventListener("change", refreshAttendanceTable);
  $("#save-attendance").addEventListener("click", saveAttendance);
}
function refreshAttendanceTable() {
  const date = $("#attendance-date").value;
  const shift = $("#attendance-shift").value;
  const employees = activeEmployees().filter(e => !shift || e.shift === shift);
  $("#attendance-table").innerHTML = employees.map(e => {
    const row = data.attendance.find(a => a.employeeId === e.id && a.date === date);
    return `<tr>
      <td><strong>${escapeHtml(e.name)}</strong></td><td>${escapeHtml(e.nationalId)}</td><td>${escapeHtml(e.shift)}</td>
      <td><select class="attendance-status" data-attendance="${e.id}">
        ${["حاضر", "غائب", "إجازة"].map(status => `<option ${row?.status === status ? "selected" : ""}>${status}</option>`).join("")}
      </select></td>
      <td><input data-attendance-note="${e.id}" value="${escapeHtml(row?.note || "")}" placeholder="ملاحظة"></td>
    </tr>`;
  }).join("") || emptyRow(5, "لا يوجد عاملون نشطون في الوردية المحددة");
}
function saveAttendance() {
  const date = $("#attendance-date").value;
  const shift = $("#attendance-shift").value;
  if (!date) return;
  $$("[data-attendance]").forEach(select => {
    const employeeId = select.dataset.attendance;
    const note = $(`[data-attendance-note="${employeeId}"]`)?.value.trim() || "";
    const index = data.attendance.findIndex(a => a.employeeId === employeeId && a.date === date);
    const record = { id: index >= 0 ? data.attendance[index].id : uid("att"), employeeId, date, status: select.value, note };
    if (index >= 0) data.attendance[index] = record;
    else data.attendance.push(record);
  });
  if (!saveData()) return;
  activeView = "attendance";
  render();
  $("#attendance-date").value = date;
  $("#attendance-shift").value = shift;
  refreshAttendanceTable();
  toast("تم حفظ سجل الحضور");
}

function renderMovements() {
  $("#app").innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <h2>حركات الدخول والخروج</h2>
        <div class="toolbar">
          <input id="movement-filter-date" type="date" value="${today()}">
          <select id="movement-filter-direction"><option value="">جميع الحركات</option><option>دخول</option><option>خروج</option></select>
          <button class="primary" id="add-movement">+ تسجيل حركة</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>العامل</th><th>الوردية</th><th>الحركة</th><th>التاريخ والوقت</th><th>ملاحظة</th><th>إجراء</th></tr></thead>
        <tbody id="movement-table"></tbody>
      </table></div>
    </section>`;
  refreshMovementTable();
  $("#movement-filter-date").addEventListener("change", refreshMovementTable);
  $("#movement-filter-direction").addEventListener("change", refreshMovementTable);
  $("#add-movement").addEventListener("click", openMovementDialog);
}
function refreshMovementTable() {
  const date = $("#movement-filter-date").value;
  const direction = $("#movement-filter-direction").value;
  const movements = data.movements.filter(row =>
    (!date || row.date === date) && (!direction || row.direction === direction)
  ).sort((a,b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  $("#movement-table").innerHTML = movements.map(row => {
    const employee = employeeById(row.employeeId);
    return `<tr><td>${employee ? escapeHtml(employee.name) : "عامل محذوف"}</td><td>${employee ? escapeHtml(employee.shift) : "—"}</td>
      <td>${statusBadge(row.direction)}</td><td>${formatDate(row.date)} - ${escapeHtml(row.time)}</td>
      <td>${escapeHtml(row.note || "—")}</td>
      <td><button class="icon-btn" title="حذف" data-delete-movement="${row.id}">🗑</button></td></tr>`;
  }).join("") || emptyRow(6, "لا توجد حركات مطابقة");
}

function renderReports() {
  $("#app").innerHTML = `
    <section class="panel">
      <div class="panel-header"><h2>التقارير والتصدير</h2></div>
      <div class="report-grid">
        <div class="report-card"><h3>تقرير الحضور والغياب</h3><p>تصدير سجل الحضور حسب التاريخ المحدد بصيغة CSV.</p>
          <div class="toolbar"><input id="report-attendance-date" type="date" value="${today()}"><button class="primary" data-export="attendance">تصدير</button></div></div>
        <div class="report-card"><h3>تقرير الدخول والخروج</h3><p>تصدير حركات بوابة المعمل حسب التاريخ المحدد.</p>
          <div class="toolbar"><input id="report-movement-date" type="date" value="${today()}"><button class="primary" data-export="movements">تصدير</button></div></div>
        <div class="report-card"><h3>سجل العاملين</h3><p>تصدير بيانات العاملين والورديات والحالات الوظيفية.</p>
          <button class="primary" data-export="employees">تصدير العاملين</button></div>
      </div>
    </section>`;
}
function renderBackup() {
  $("#app").innerHTML = `
    <section class="panel">
      <div class="panel-header"><h2>النسخ الاحتياطي واستعادة البيانات</h2></div>
      <div class="backup-actions">
        <div class="backup-box"><h3>تنزيل نسخة احتياطية</h3><p>يحفظ العاملين والحضور وحركات الدخول والخروج في ملف واحد.</p><button class="primary" id="download-backup">تنزيل النسخة</button></div>
        <div class="backup-box"><h3>استعادة نسخة</h3><p>اختر ملف نسخة احتياطية تم تنزيله سابقًا.</p><input type="file" id="restore-file" accept=".json,application/json"></div>
      </div>
    </section>`;
  $("#download-backup").addEventListener("click", downloadBackup);
  $("#restore-file").addEventListener("change", restoreBackup);
}

function openEmployeeDialog(employee = null) {
  const dialog = $("#employee-dialog");
  const form = $("#employee-form");
  form.reset();
  $("#employee-dialog-title").textContent = employee ? "تعديل بيانات عامل" : "إضافة عامل";
  form.elements.id.value = employee?.id || "";
  if (employee) {
    for (const key of ["name","nationalId","phone","jobTitle","skills","department","shift","status","hireDate"]) {
      form.elements[key].value = employee[key] || "";
    }
  } else {
    form.elements.hireDate.value = today();
  }
  dialog.showModal();
}
function openMovementDialog() {
  const dialog = $("#movement-dialog");
  const select = $("#movement-employee");
  select.innerHTML = activeEmployees().map(e => `<option value="${e.id}">${escapeHtml(e.name)} - ${escapeHtml(e.shift)}</option>`).join("");
  if (!activeEmployees().length) {
    toast("أضف عاملًا نشطًا أولًا");
    return;
  }
  $("#movement-date").value = today();
  $("#movement-time").value = nowTime();
  dialog.showModal();
}

function downloadCsv(filename, headers, rows) {
  const csv = [headers, ...rows].map(row => row.map(value =>
    `"${String(value ?? "").replace(/"/g, '""')}"`
  ).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
function exportAttendance(date) {
  const rows = data.attendance.filter(row => row.date === date).map(row => {
    const employee = employeeById(row.employeeId);
    return [employee?.name || "محذوف", employee?.nationalId || "", employee?.shift || "", row.status, row.note || ""];
  });
  downloadCsv(`حضور-${date}.csv`, ["الاسم","رقم الهوية","الوردية","الحالة","ملاحظة"], rows);
}
function exportMovements(date) {
  const rows = data.movements.filter(row => row.date === date).map(row => {
    const employee = employeeById(row.employeeId);
    return [employee?.name || "محذوف", employee?.shift || "", row.direction, row.date, row.time, row.note || ""];
  });
  downloadCsv(`حركات-${date}.csv`, ["الاسم","الوردية","الحركة","التاريخ","الوقت","ملاحظة"], rows);
}
function exportEmployees() {
  const rows = data.employees.map(e => [e.name,e.nationalId,e.phone || "",e.jobTitle,e.skills || "",e.department,e.shift,e.status,e.hireDate]);
  downloadCsv("العاملون.csv", ["الاسم","رقم الهوية","الهاتف","المسمى الوظيفي","المهارات","القسم","الوردية","الحالة","تاريخ التعيين"], rows);
}
function downloadBackup() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `نسخة-المعمل-${today()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
async function restoreBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const restored = JSON.parse(await file.text());
    const safeId = value => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);
    const validEmployee = row => row && safeId(row.id) &&
      typeof row.name === "string" && typeof row.nationalId === "string" &&
      typeof row.jobTitle === "string" && typeof row.department === "string" &&
      ["نهاري", "ليلي"].includes(row.shift) && typeof row.status === "string";
    const validAttendance = row => row && safeId(row.id) &&
      safeId(row.employeeId) && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
      ["حاضر", "غائب", "إجازة"].includes(row.status);
    const validMovement = row => row && safeId(row.id) &&
      safeId(row.employeeId) && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
      /^\d{2}:\d{2}$/.test(row.time) && ["دخول", "خروج"].includes(row.direction);
    if (!Array.isArray(restored.employees) || !restored.employees.every(validEmployee) ||
      !Array.isArray(restored.attendance) || !restored.attendance.every(validAttendance) ||
      !Array.isArray(restored.movements) || !restored.movements.every(validMovement)) throw new Error();
    data = restored;
    if (!saveData()) return;
    toast("تمت استعادة النسخة الاحتياطية");
  } catch {
    toast("الملف غير صالح");
  }
  event.target.value = "";
}

$$(".nav-item[data-view]").forEach(button => button.addEventListener("click", () => {
  activeView = button.dataset.view;
  $$(".nav-item").forEach(item => item.classList.remove("active"));
  button.classList.add("active");
  render();
}));
document.addEventListener("click", event => {
  const nav = event.target.closest("[data-nav]");
  if (nav) {
    activeView = nav.dataset.nav;
    $$(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === activeView));
    render();
  }
  const edit = event.target.closest("[data-edit-employee]");
  if (edit) openEmployeeDialog(employeeById(edit.dataset.editEmployee));
  const removeEmployee = event.target.closest("[data-delete-employee]");
  if (removeEmployee) {
    const employee = employeeById(removeEmployee.dataset.deleteEmployee);
    if (confirm(`هل تريد حذف العامل "${employee.name}"؟`)) {
      data.employees = data.employees.filter(e => e.id !== employee.id);
      if (!saveData()) return;
      refreshEmployeeTable();
      toast("تم حذف العامل");
    }
  }
  const removeMovement = event.target.closest("[data-delete-movement]");
  if (removeMovement) {
    data.movements = data.movements.filter(row => row.id !== removeMovement.dataset.deleteMovement);
    if (!saveData()) return;
    refreshMovementTable();
    toast("تم حذف الحركة");
  }
  const exportButton = event.target.closest("[data-export]");
  if (exportButton) {
    const type = exportButton.dataset.export;
    if (type === "attendance") exportAttendance($("#report-attendance-date").value);
    if (type === "movements") exportMovements($("#report-movement-date").value);
    if (type === "employees") exportEmployees();
  }
});
$("#employee-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const employee = {
    id: values.id || uid("emp"),
    name: values.name.trim(),
    nationalId: values.nationalId.trim(),
    phone: values.phone.trim(),
    jobTitle: values.jobTitle.trim(),
    skills: values.skills.trim(),
    department: values.department,
    shift: values.shift,
    status: values.status,
    hireDate: values.hireDate
  };
  if (!employee.name || !employee.nationalId || !employee.jobTitle) return;
  const index = data.employees.findIndex(e => e.id === employee.id);
  if (index >= 0) data.employees[index] = employee;
  else data.employees.push(employee);
  if (!saveData()) return;
  $("#employee-dialog").close();
  refreshEmployeeTable();
  toast("تم حفظ بيانات العامل");
});
$("#movement-form").addEventListener("submit", event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  if (!values.employeeId || !values.date || !values.time) return;
  data.movements.push({
    id: uid("mov"),
    employeeId: values.employeeId,
    date: values.date,
    time: values.time,
    direction: values.direction,
    note: values.note.trim()
  });
  if (!saveData()) return;
  $("#movement-dialog").close();
  if (activeView === "movements") refreshMovementTable();
  render();
  toast("تم تسجيل الحركة");
});

$$("[data-close-dialog]").forEach(button => button.addEventListener("click", () => $("#employee-dialog").close()));
$$("[data-close-movement]").forEach(button => button.addEventListener("click", () => $("#movement-dialog").close()));
$("#quick-action").addEventListener("click", openMovementDialog);

$("#current-date").textContent = new Intl.DateTimeFormat("ar", {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric"
}).format(new Date());
render();
