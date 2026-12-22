import { test, expect } from "@playwright/test";

function localDate(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${day}.${month}.${year}`;
}

function displayDate(dateValue) {
  return dateValue;
}

function parseDateValue(value) {
  const [day, month, year] = value.split(".").map(Number);
  return new Date(year, month - 1, day);
}

function compareDateValues(a, b) {
  return parseDateValue(a).getTime() - parseDateValue(b).getTime();
}

function valeriaFixture({ packages = [], lessons = [], packageOptions = [8, 12] } = {}) {
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  return {
    version: 1,
    students: [{
      id: "valeria", name: "Валерия", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8,
      schedule, scheduleStartDate: "09.11.2026", historyStartDate: "09.11.2026",
      scheduleVersions: [{ from: "09.11.2026", schedule }], packages
    }],
    lessons, vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions, account: { firstName: "Имя", lastName: "Фамилия", avatarEmoji: "Ф", photoDataUrl: "" },
    appSettings: {
      historyPackageMode: "dates", lessonDurationOptions: [45, 60, 90],
      enabledLessonDurations: [45, 60, 90], scheduleStartTime: "10:00",
      scheduleEndTime: "23:00", valeriaPackageResetV1: true, valeriaPackagesClearedV2: true
    }
  };
}

async function choosePackageStatus(page, lessonId, value) {
  const picker = page.locator('[data-package-status="' + lessonId + '"]').locator("xpath=..");
  await picker.locator("[data-package-status-trigger]").click();
  await picker.locator('[data-package-status-choice="' + value + '"]').click();
}

async function fillMaskedDate(locator,value) {
  await locator.fill("");
  await locator.type(displayDate(value).replace(/\D/g, ""));
  await expect(locator).toHaveValue(displayDate(value));
}

async function confirmPackageTransfer(page, lessonId, targetDate) {
  await choosePackageStatus(page, lessonId, "Перенести на");
  const dateInput = page.locator('[data-transfer-date-input="' + lessonId + '"]');
  await expect(dateInput).toBeVisible();
  await expect(dateInput).toHaveAttribute("type", "text");
  await expect(dateInput).toHaveAttribute("placeholder", "ДД.ММ.ГГГГ");
  await page.locator('[data-transfer-reason="' + lessonId + '"]').selectOption("Перенос");
  await fillMaskedDate(dateInput, targetDate);
  await page.locator('[data-confirm-package-transfer="' + lessonId + '"]').click();
}

function nextDateForSchedule(afterDate, schedule) {
  const date = parseDateValue(afterDate);
  for (let i = 0; i < 60; i++) {
    date.setDate(date.getDate() + 1);
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][date.getDay()];
    if (schedule.some(item => item.day === day)) return localDate(date);
  }
  throw new Error("Не удалось найти следующую дату расписания");
}

function nextMonday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  do { date.setDate(date.getDate() + 1); } while (date.getDay() !== 1);
  return localDate(date);
}


function durationFixture(firstDate, durationDays=40, vacations=[]) {
  const start = parseDateValue(firstDate);
  const labels = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const firstDay = labels[start.getDay()];
  const second = new Date(start);
  second.setDate(second.getDate() + 3);
  const schedule = [
    { day: firstDay, start: "11:00", end: "12:00" },
    { day: labels[second.getDay()], start: "11:00", end: "12:00" }
  ];
  return {
    version: 1,
    students: [{
      id: "pw-duration-case", name: "Проверка срока", status: "Активный",
      lessonDuration: 60, days: schedule.map(item => item.day), frequency: 2,
      packageSize: 1, schedule, scheduleStartDate: firstDate, historyStartDate: firstDate,
      scheduleVersions: [{ from: firstDate, schedule }], packages: []
    }],
    lessons: [], vacations, workdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
    packageOptions: [1, 8, 12],
    appSettings: {
      historyPackageMode: "dates", durationLimitEnabled: true, packageDurationDays: durationDays,
      lessonDurationOptions: [45, 60, 90], enabledLessonDurations: [45, 60, 90],
      scheduleStartTime: "10:00", scheduleEndTime: "23:00"
    }
  };
}

async function createDurationPackage(page, firstDate, durationDays, vacations=[]) {
  const fixture = durationFixture(firstDate, durationDays, vacations);
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-duration-case"]').click();
  await page.locator("#togglePackageBuilder").click();
  await expect(page.locator("#newPackageDuration")).toHaveValue(String(durationDays));
  await page.locator("#newPackageSize").selectOption("1");
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(firstDate));
  for (const row of await page.locator("#packageScheduleEditor .package-schedule-row").all()) {
    await row.locator("[data-package-start]").fill("11:00");
  }
  await page.locator("#calculatePackageDates").click();
  await page.locator("#saveNewPackage").click();
  return page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
}

function mondayOfCurrentWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

test("первое открытие загружает актуальные стартовые данные Валерии без потерь", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem("teacherCabinetDataV1");
    const NativeDate = Date;
    class FixedDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : ["2026-12-18T12:00:00"])); }
      static now() { return new NativeDate("2026-12-18T12:00:00").valueOf(); }
    }
    window.Date = FixedDate;
  });
  await page.goto("/");

  const readInitialData = () => page.evaluate(async () => {
    const data = await import("/js/data.js?v=20261218-5");
    const student = data.studentRecords.find(item => item.id === "valeria");
    const lessons = data.lessonRecords.filter(item => item.studentId === "valeria");
    return {
      student: {
        name: student.name,
        status: student.status,
        lessonDuration: student.lessonDuration,
        days: student.days,
        frequency: student.frequency,
        packageSize: student.packageSize,
        schedule: student.schedule,
        scheduleStartDate: student.scheduleStartDate,
        historyStartDate: student.historyStartDate,
        packages: student.packages
      },
      lessons
    };
  });

  const expectedSchedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const expectedDates = [
    ["09.11.2026", "09.11.2026", "Проведено"],
    ["12.11.2026", "12.11.2026", "Проведено"],
    ["16.11.2026", "16.11.2026", "Проведено"],
    ["19.11.2026", "19.11.2026", "Проведено"],
    ["23.11.2026", "23.11.2026", "Проведено"],
    ["30.11.2026", "26.11.2026", "Проведено"],
    ["03.12.2026", "03.12.2026", "Проведено"],
    ["07.12.2026", "07.12.2026", "Не отмечено"]
  ];

  const firstLoad = await readInitialData();
  expect(firstLoad.student).toMatchObject({
    name: "Валерия",
    status: "Активный",
    lessonDuration: 60,
    days: ["Пн", "Чт"],
    frequency: 2,
    packageSize: 8,
    schedule: expectedSchedule,
    scheduleStartDate: "09.11.2026",
    historyStartDate: "09.11.2026"
  });
  expect(firstLoad.student.packages).toHaveLength(1);
  expect(firstLoad.student.packages[0]).toMatchObject({
    id: "valeria-package-2026-11",
    size: 8,
    status: "Активный",
    firstLessonDate: "09.11.2026",
    baseEndDate: "18.12.2026",
    endDate: "18.12.2026"
  });
  expect(firstLoad.student.packages[0].transferEvents).toEqual([{
    id: "valeria-transfer-2026-11-26",
    lessonId: "valeria-lesson-2026-11-30",
    createdAt: "30.11.2026",
    affectedLessonIds: ["valeria-lesson-2026-11-30"]
  }]);
  expect(firstLoad.lessons).toHaveLength(8);
  expect(firstLoad.lessons.map(item => [item.date, item.originalDate, item.status])).toEqual(expectedDates);
  expect(firstLoad.lessons.every(item => item.packageId === "valeria-package-2026-11")).toBe(true);
  expect(firstLoad.lessons.find(item => item.date === "30.11.2026").transferEventId).toBe("valeria-transfer-2026-11-26");

  await page.getByRole("button", { name: "Ученики" }).click();
  await expect(page.locator('[data-student-id="valeria"]')).toContainText("Валерия");
  await page.locator('[data-student-id="valeria"]').click();
  await expect(page.locator("#activePackageCard .package-lesson-row")).toHaveCount(8);
  await expect(page.locator('#activePackageCard [data-package-row="valeria-lesson-2026-11-30"]')).toContainText("26.11.2026");
  await expect(page.locator('#activePackageCard [data-transfer-preview="valeria-lesson-2026-11-30"]')).toHaveText("30.11.2026");

  await page.reload();
  const afterReload = await readInitialData();
  expect(afterReload).toEqual(firstLoad);
});

test("приложение открывается, страницы и режимы расписания доступны", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#boardView")).toBeVisible();

  await page.getByRole("button", { name: "Ученики" }).click();
  await expect(page.locator("#students")).toBeVisible();
  await expect(page.locator("#studentsAll")).toBeVisible();

  await page.getByRole("button", { name: "Настройки" }).click();
  await expect(page.locator("#settings")).toBeVisible();
  await expect(page.locator("#vacFrom")).toBeAttached();

  await page.getByRole("button", { name: "Главная страница" }).click();
  await page.getByRole("button", { name: "Календарь" }).click();
  await expect(page.locator("#calendarView")).toHaveClass(/active/);
  await page.getByRole("button", { name: "Доска" }).click();
  await expect(page.locator("#boardView")).toBeVisible();

  expect(pageErrors, "Ошибки JavaScript в браузере").toEqual([]);
});

test("неактивным ученикам не создаются новые занятия автоматически", async ({ page }) => {
  const monday = localDate(mondayOfCurrentWeek());
  const fixture = {
    version: 1,
    students: [{
      id: "pw-inactive",
      name: "Неактивный ученик",
      emoji: "🧪",
      status: "Неактивный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: "",
      historyStartDate: "",
      scheduleVersions: [],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toHaveLength(0);
});

test("автоматическая генерация не создаёт занятия за пределами срока активного абонемента", async ({ page }) => {
  const monday = mondayOfCurrentWeek();
  const firstLessonDate = new Date(monday);
  firstLessonDate.setDate(firstLessonDate.getDate() - 30);
  const endDate = new Date(monday);
  endDate.setDate(endDate.getDate() + 2);
  const dateValue = date => localDate(date);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-expiry",
      name: "Тест срока абонемента",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule: [
        { day: "Пн", start: "11:00", end: "12:00" },
        { day: "Чт", start: "11:00", end: "12:00" }
      ],
      scheduleStartDate: dateValue(firstLessonDate),
      scheduleVersions: [{
        from: dateValue(firstLessonDate),
        schedule: [
          { day: "Пн", start: "11:00", end: "12:00" },
          { day: "Чт", start: "11:00", end: "12:00" }
        ]
      }],
      packages: [{
        id: "pw-package-expiry-active",
        number: 1,
        size: 8,
        status: "Активный",
        firstLessonDate: dateValue(firstLessonDate),
        baseEndDate: dateValue(endDate),
        endDate: dateValue(endDate),
        schedule: [
          { day: "Пн", start: "11:00", end: "12:00" },
          { day: "Чт", start: "11:00", end: "12:00" }
        ]
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toHaveLength(1);
  expect(saved.lessons[0]).toMatchObject({
    studentId: "pw-package-expiry",
    packageId: "pw-package-expiry-active",
    date: dateValue(monday),
    status: "Не отмечено"
  });
});



test("автоматическая генерация пропускает занятие при конфликте времени с другим учеником", async ({ page }) => {
  const monday = localDate(mondayOfCurrentWeek());
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const fixture = { version: 1, students: [
    { id: "pw-existing-owner", name: "Первый ученик", status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
      schedule, scheduleStartDate: offsetDate(-30), scheduleVersions: [{ from: offsetDate(-30), schedule }], packages: [] },
    { id: "pw-conflicting-owner", name: "Второй ученик", status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
      schedule, scheduleStartDate: offsetDate(-30), scheduleVersions: [{ from: offsetDate(-30), schedule }], packages: [] }
  ], lessons: [{ id: "pw-existing-lesson", studentId: "pw-existing-owner", date: monday, originalDate: monday,
    start: "11:00", end: "12:00", originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено" }],
  vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12] };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toHaveLength(1);
  expect(saved.lessons[0].id).toBe("pw-existing-lesson");
});

test("автоматическая генерация не создаёт занятия во время отпуска преподавателя", async ({ page }) => {
  const monday = mondayOfCurrentWeek();
  const lessonDate = localDate(monday);
  const fixture = { version: 1, students: [{
    id: "pw-student", name: "Тестовый ученик", status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
    schedule: [{ day: "Пн", start: "11:00", end: "12:00" }], scheduleStartDate: "", historyStartDate: "", scheduleVersions: [], packages: []
  }], lessons: [], vacations: [{ from: lessonDate, to: lessonDate }],
  workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12] };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  let warningShown = false;
  page.on("dialog", async dialog => { warningShown = true; await dialog.accept(); });
  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toHaveLength(0);
  expect(warningShown).toBe(false);
});


function offsetDate(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

test("пауза сохраняет расписание, продлевает абонемент без повторного начисления и оставляет решение по уроку преподавателю", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-5);
  const pauseEnd = offsetDate(-3);
  const pausedLessonDate = offsetDate(-4);
  const baseEndDate = offsetDate(20);
  const firstLessonAfterPause = today;
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const futureTransferDate = nextDateForSchedule(pauseEnd, schedule);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause",
      name: "Тест паузы",
      emoji: "⏸️",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-30),
      historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{
        id: "pw-pause-package",
        number: 1,
        size: 8,
        price: 8000,
        status: "Активный",
        firstLessonDate: offsetDate(-10),
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 0,
        schedule
      }]
    }],
    lessons: [{
      id: "pw-pause-lesson",
      studentId: "pw-pause",
      packageId: "pw-pause-package",
      date: pausedLessonDate,
      start: "11:00",
      end: "12:00",
      originalDate: pausedLessonDate,
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  page.on("dialog", async dialog => {
    console.log("PAUSE TEST DIALOG:",dialog.message());
    if (dialog.type() === "prompt") {
      const message = dialog.message();
      if (message.includes("начала паузы")) await dialog.accept(displayDate(pauseStart));
      else if (message.includes("окончания паузы")) await dialog.accept(displayDate(pauseEnd));
      else if (message.includes("первого занятия после паузы")) await dialog.accept(displayDate(firstLessonAfterPause));
      else await dialog.dismiss();
    } else if (dialog.type() === "confirm") {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause"]').click();

  await page.locator("#studentStatus").selectOption("На паузе");
  await expect(page.locator("#studentStatus")).toHaveValue("На паузе");
  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(0);

  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("Активный");
  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(2);

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students.find(item => item.id === "pw-pause");
  let pkg = student.packages[0];
  expect(student.pausePeriods).toEqual([{ from: pauseStart, to: pauseEnd }]);
  expect(student.status).toBe("Активный");
  expect(pkg.pauseExtensionDays).toBe(2);
  expect(pkg.endDate).toBe(offsetDate(22));

  await page.reload();
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause"]').click();
  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(2);

  await confirmPackageTransfer(page, "pw-pause-lesson", futureTransferDate);

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const movedLesson = saved.lessons.find(item => item.id === "pw-pause-lesson");
  expect(movedLesson.date).not.toBe(pausedLessonDate);
  expect(movedLesson.originalDate).toBe(pausedLessonDate);
  expect(movedLesson.status).toBe("Перенесено");

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  student = saved.students.find(item => item.id === "pw-pause");
  pkg = student.packages[0];
  expect(pkg.pauseExtensionDays).toBe(2);
  expect(pkg.endDate).toBe(offsetDate(22));
});

test("перенос из карточки абонемента блокируется при конфликте с регулярным расписанием другого ученика", async ({ page }) => {
  const today = offsetDate(0);
  const lessonDate = offsetDate(-1);
  const targetDate = offsetDate(6);
  const targetDay = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(targetDate).getDay()];
  const firstSchedule = [
    { day: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(lessonDate).getDay()], start: "11:00", end: "12:00" }
  ];
  const otherSchedule = [{ day: targetDay, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [
      {
        id: "pw-transfer-owner",
        name: "Ученик переноса",
        status: "Активный",
        days: firstSchedule.map(item => item.day),
        frequency: 1,
        packageSize: 8,
        schedule: firstSchedule,
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{ from: offsetDate(-30), schedule: firstSchedule }],
        packages: [{
          id: "pw-transfer-package",
          number: 1,
          size: 8,
          price: 8000,
          status: "Активный",
          firstLessonDate: lessonDate,
          baseEndDate: offsetDate(39),
          endDate: offsetDate(39),
          schedule: firstSchedule
        }]
      },
      {
        id: "pw-transfer-other",
        name: "Другой ученик",
        status: "Активный",
        days: [targetDay],
        frequency: 1,
        packageSize: 8,
        schedule: otherSchedule,
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{ from: offsetDate(-30), schedule: otherSchedule }],
        packages: []
      }
    ],
    lessons: [{
      id: "pw-transfer-lesson",
      studentId: "pw-transfer-owner",
      packageId: "pw-transfer-package",
      date: lessonDate,
      start: "11:00",
      end: "12:00",
      originalDate: lessonDate,
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-transfer-owner"]').click();
  let dialogMessage = "";
  page.once("dialog", async dialog => {
    dialogMessage = dialog.message();
    await dialog.accept();
  });
  await choosePackageStatus(page, "pw-transfer-lesson", "Перенести на");
  await page.locator('[data-transfer-reason="pw-transfer-lesson"]').selectOption("Перенос");
  const transferDate = page.locator('[data-transfer-date-input="pw-transfer-lesson"]');
  await expect(transferDate).toBeVisible();
  await transferDate.fill(displayDate(targetDate));
  await page.locator('[data-confirm-package-transfer="pw-transfer-lesson"]').click();
  expect(dialogMessage).toContain("нет подходящей свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const lesson = saved.lessons.find(item => item.id === "pw-transfer-lesson");
  expect(lesson.date).toBe(lessonDate);
  expect(lesson.start).toBe("11:00");
  expect(lesson.end).toBe("12:00");
  expect(lesson.status).toBe("Не отмечено");
});

test("перенос на дату вне обычного расписания не сохраняется", async ({ page }) => {
  const lessonDate = offsetDate(-1);
  const invalidTargetDate = offsetDate(5);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(lessonDate).getDay()];
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-transfer-invalid-day",
      name: "Проверка даты вне расписания",
      status: "Активный",
      days: [day],
      frequency: 1,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{
        id: "pw-transfer-invalid-day-package",
        size: 8,
        status: "Активный",
        firstLessonDate: lessonDate,
        baseEndDate: offsetDate(39),
        endDate: offsetDate(39),
        schedule
      }]
    }],
    lessons: [{
      id: "pw-transfer-invalid-day-lesson",
      studentId: "pw-transfer-invalid-day",
      packageId: "pw-transfer-invalid-day-package",
      date: lessonDate,
      start: "11:00",
      end: "12:00",
      originalDate: lessonDate,
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-transfer-invalid-day"]').click();

  let warning = "";
  page.once("dialog", async dialog => {
    warning = dialog.message();
    await dialog.accept();
  });
  await choosePackageStatus(page, "pw-transfer-invalid-day-lesson", "Перенести на");
  await page.locator('[data-transfer-reason="pw-transfer-invalid-day-lesson"]').selectOption("Перенос");
  const dateInput = page.locator('[data-transfer-date-input="pw-transfer-invalid-day-lesson"]');
  await expect(dateInput).toBeVisible();
  await dateInput.fill(displayDate(invalidTargetDate));
  await page.locator('[data-confirm-package-transfer="pw-transfer-invalid-day-lesson"]').click();
  expect(warning).toContain("нет подходящей свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0]).toMatchObject({
    date: lessonDate,
    start: "11:00",
    end: "12:00",
    status: "Не отмечено"
  });
  expect(saved.students[0].packages[0].transferEvents || []).toHaveLength(0);
});


test("отмена снятия паузы не меняет статус, даты и абонемент", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-3);
  const baseEndDate = offsetDate(15);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-cancel",
      name: "Тест отмены паузы",
      status: "На паузе",
      pauseStartDate: pauseStart,
      pauseScheduleSnapshot: schedule,
      days: [],
      frequency: 0,
      packageSize: 8,
      schedule: [],
      scheduleStartDate: today,
      scheduleVersions: [{ from: today, schedule: [] }],
      packages: [{
        id: "pw-pause-cancel-package",
        size: 8,
        status: "Активный",
        firstLessonDate: offsetDate(-10),
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 0,
        schedule
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  let firstLessonPromptDefault = "";
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.dismiss();
    } else {
      await dialog.dismiss();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-cancel"]').click();
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("На паузе");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-cancel");
  expect(student.status).toBe("На паузе");
  expect(student.pauseStartDate).toBe(pauseStart);
  expect(student.pausePeriods || []).toHaveLength(0);
  expect(student.packages[0].pauseExtensionDays).toBe(0);
  expect(student.packages[0].endDate).toBe(baseEndDate);
});


test("продление за отпуск считает только дни в исходном сроке и не начисляет их повторно", async ({ page }) => {
  const firstLessonDate = offsetDate(-10);
  const baseEndDate = offsetDate(10);
  const expectedEndDate = offsetDate(18);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-vacation-extension",
      name: "Тест продления отпуска",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: firstLessonDate,
      scheduleVersions: [],
      packages: [{
        id: "pw-vacation-package",
        number: 1,
        size: 8,
        status: "Активный",
        firstLessonDate,
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 2,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }]
      }]
    }],
    lessons: [],
    vacations: [
      { from: offsetDate(-2), to: offsetDate(0) },
      { from: offsetDate(8), to: offsetDate(14) }
    ],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students[0].packages[0];
  expect(pkg.baseEndDate).toBe(baseEndDate);
  expect(pkg.endDate).toBe(expectedEndDate);

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.baseEndDate).toBe(baseEndDate);
  expect(pkg.endDate).toBe(expectedEndDate);
});


test("совпадающие дни отпуска преподавателя и паузы ученика продлевают абонемент только один раз", async ({ page }) => {
  const firstLessonDate = offsetDate(-10);
  const baseEndDate = offsetDate(10);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-overlapping-pause-vacation",
      name: "Проверка совпадения паузы и отпуска",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: firstLessonDate,
      scheduleVersions: [],
      pausePeriods: [{ from: offsetDate(-1), to: offsetDate(2) }],
      packages: [{
        id: "pw-overlapping-pause-vacation-package",
        number: 1,
        size: 8,
        status: "Активный",
        firstLessonDate,
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 3,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }]
      }]
    }],
    lessons: [],
    vacations: [{ from: offsetDate(-2), to: offsetDate(0) }],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students[0].packages[0];
  // 3 vacation days + 3 counted pause days - 1 overlapping day = 5 extension days.
  expect(pkg.endDate).toBe(offsetDate(15));

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.endDate).toBe(offsetDate(15));
});

test("пауза в один день не отменяет продление за совпадающий день отпуска", async ({ page }) => {
  const firstLessonDate = offsetDate(-10);
  const baseEndDate = offsetDate(10);
  const sameDay = offsetDate(0);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-same-day-pause-vacation",
      name: "Проверка нулевой паузы",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: firstLessonDate,
      scheduleVersions: [],
      pausePeriods: [{ from: sameDay, to: sameDay }],
      packages: [{
        id: "pw-same-day-pause-vacation-package",
        size: 8,
        status: "Активный",
        firstLessonDate,
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 0,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }]
      }]
    }],
    lessons: [],
    vacations: [{ from: sameDay, to: sameDay }],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  await page.goto("/");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].pauseExtensionDays).toBe(0);
  expect(saved.students[0].packages[0].baseEndDate).toBe(baseEndDate);
  expect(saved.students[0].packages[0].endDate).toBe(offsetDate(11));
});

test("изменение статуса занятия в абонементе синхронизируется с расписанием и остатком", async ({ page }) => {
  const today = offsetDate(0);
  const mondayOffset = -((parseDateValue(today).getDay() + 6) % 7);
  const lessonDate = offsetDate(mondayOffset);
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-status-sync", name: "Проверка статуса абонемента",
      status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
      schedule, scheduleStartDate: offsetDate(-30), historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{
        id: "pw-package-status-sync-pkg", number: 1, size: 8, price: 8000,
        status: "Активный", firstLessonDate: offsetDate(-30), baseEndDate: offsetDate(9),
        endDate: offsetDate(9), schedule
      }]
    }],
    lessons: [{
      id: "pw-package-status-sync-lesson", studentId: "pw-package-status-sync",
      packageId: "pw-package-status-sync-pkg", date: lessonDate,
      start: "11:00", end: "12:00", originalDate: lessonDate,
      originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено"
    }],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwPackageStatusSyncFixture")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwPackageStatusSyncFixture", "1");
    }
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-status-sync"]').click();
  await choosePackageStatus(page, "pw-package-status-sync-lesson", "Сгорело");
  await expect(page.locator('#activePackageCard .package-stat.burned strong')).toHaveText("1");
  await expect(page.locator('#activePackageCard .package-stat.remaining strong')).toHaveText("7");
  await page.getByRole("button", { name: "Главная страница" }).click();
  await page.getByRole("button", { name: "Доска" }).click();
  await expect(page.locator('#boardView .lesson-card.burned[data-open-lesson="pw-package-status-sync-lesson"]')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0].status).toBe("Сгорело");
});

test("исторический абонемент сохраняет ручные данные, статистику переносов и решения по остатку", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-historical",
      name: "Тест исторического абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: "01.01.2030",
      historyStartDate: "01.01.2030",
      scheduleVersions: [{ from: "01.01.2030", schedule: [{ day: "Пн", start: "11:00", end: "12:00" }] }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12],
    appSettings: { historyPackageMode: "detailed" }
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  page.on("dialog", async dialog => { await dialog.accept(); });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical"]').click();
  await page.locator("#togglePackageBuilder").click();

  await page.locator("#histFirstDate").fill("06.01.2025");
  await page.locator("#histLastDate").fill("01.02.2025");
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#histSize").fill("8");
  await page.locator("#histPrice").fill("8000");
  await page.locator("#histCompleted").fill("4");

  await page.locator("#histAddBurnDate").click();
  await page.locator("#histBurnedDates [data-hist-new-burn]").fill("10.01.2025");
  await page.locator("#histAddTransferDate").click();
  await page.locator("#histTransferDates [data-hist-new-original]").fill("13.01.2025");
  await page.locator("#histTransferDates [data-hist-new-actual]").fill("15.01.2025");
  await page.locator("#saveHistoricalPackage").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students[0];
  let pkg = student.packages[0];
  expect(pkg.status).toBe("Исторический");
  expect(pkg.historical).toBe(true);
  expect(pkg.firstLessonDate).toBe("06.01.2025");
  expect(pkg.endDate).toBe("01.02.2025");
  expect(pkg.price).toBe(8000);
  expect(pkg.completedCount).toBe(4);
  expect(pkg.burnedDates).toEqual(["10.01.2025"]);
  expect(pkg.transferRecords).toEqual([{ originalDate: "13.01.2025", actualDate: "15.01.2025" }]);
  expect(pkg.transferredCount).toBeNull();
  expect(pkg.remainingLessons).toHaveLength(3);
  expect(saved.lessons).toHaveLength(0);

  await page.locator("#showPackageHistory").click();
  await page.locator("#packageHistoryList summary").click();
  await expect(page.locator("#packageHistoryList .historical-remaining-row")).toHaveCount(3);

  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 1");
  const remainingStatus = page.locator("#packageHistoryList [data-hist-remaining-status]").first();
  await remainingStatus.selectOption("Перенести на");
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 1");
  await page.locator("#packageHistoryList summary").click();
  const transferFields = page.locator("#packageHistoryList .historical-remaining-row").first();
  await transferFields.locator("[data-hist-remaining-date]").fill("03.02.2025");
  await transferFields.locator("[data-hist-remaining-start]").fill("13:00");
  await transferFields.locator("[data-hist-remaining-end]").fill("14:00");
  await transferFields.getByRole("button", { name: "Сохранить" }).click();

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.remainingLessons[0]).toMatchObject({ status: "Перенести на", date: "03.02.2025", start: "13:00", end: "14:00", transferCounted: true });
  expect(pkg.remainingLessons).toHaveLength(3);
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 2");

  await page.locator("#packageHistoryList summary").click();
  const savedTransferFields = page.locator("#packageHistoryList .historical-remaining-row").first();
  await savedTransferFields.locator("[data-hist-remaining-date]").fill("04.02.2025");
  await savedTransferFields.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 2");

  await page.locator("#packageHistoryList summary").click();
  await page.locator("#packageHistoryList [data-hist-remaining-status]").first().selectOption("Проведено");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.remainingLessons[0].status).toBe("Проведено");
  expect(pkg.remainingLessons[0].transferCounted).toBe(true);
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 2");

  await page.locator("#packageHistoryList summary").click();
  const burnedDateInput = page.locator("#packageHistoryList [data-hist-burn-date]");
  await burnedDateInput.fill("11.01.2025");
  await burnedDateInput.press("Tab");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].burnedDates).toEqual(["11.01.2025"]);

  await page.locator("#packageHistoryList summary").click();
  await page.locator("#packageHistoryList [data-hist-delete-burn]").click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.burnedDates).toEqual([]);
  expect(pkg.remainingLessons).toHaveLength(4);
  expect(saved.lessons).toHaveLength(0);

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.historical).toBe(true);
  expect(pkg.transferRecords).toEqual([{ originalDate: "13.01.2025", actualDate: "15.01.2025" }]);
  expect(pkg.burnedDates).toEqual([]);
  expect(pkg.remainingLessons).toHaveLength(4);
  expect(pkg.remainingLessons[0]).toMatchObject({ status: "Проведено", date: "04.02.2025", start: "13:00", end: "14:00", transferCounted: true });
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical"]').click();
  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 2");
  expect(saved.lessons).toHaveLength(0);
});

test("статистика учитывает оплату подробного исторического абонемента и не добавляет периодный без цены", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-historical-statistics",
      name: "Проверка статистики истории",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [
        {
          id: "pw-historical-statistics-detailed",
          historical: true,
          status: "Исторический",
          number: 1,
          firstLessonDate: "06.01.2025",
          endDate: "01.02.2025",
          paymentDate: "01.01.2025",
          size: 8,
          price: 8000,
          completedCount: 4,
          burnedCount: 0,
          transferredCount: 0,
          burnedDates: [],
          transferRecords: [],
          remainingLessons: Array.from({ length: 4 }, (_, index) => ({ id: "pw-historical-statistics-left-" + index, status: "Осталось" }))
        },
        {
          id: "pw-historical-statistics-period",
          historical: true,
          periodOnly: true,
          status: "Завершён",
          firstLessonDate: "01.02.2025",
          endDate: "28.02.2025",
          paymentDate: "01.02.2025"
        }
      ]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Статистика" }).click();

  const year = page.locator(".statistics-year").filter({ hasText: "2025 год" });
  await expect(year).toContainText("8 000 ₽");
  await expect(year).not.toContainText("13 000 ₽");
  await expect(page.locator("#statisticsYears")).toContainText("Январь");
  await expect(page.locator("#statisticsYears")).toContainText("Февраль");
  await expect(year.locator(".statistics-year-total")).toHaveText("8 000 ₽");
  await expect(page.locator("#statisticsYears")).toContainText("Оплат пока нет.");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages).toHaveLength(2);
});

test("исторический абонемент не позволяет добавить переносов больше, чем проведённых занятий", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-historical-transfer-limit",
      name: "Проверка лимита переносов",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "pw-historical-transfer-limit-package",
        historical: true,
        status: "Исторический",
        firstLessonDate: "06.01.2025",
        endDate: "01.02.2025",
        size: 2,
        price: 2000,
        completedCount: 0,
        burnedCount: 0,
        burnedDates: [],
        transferredCount: 0,
        transferRecords: [],
        remainingLessons: [
          { id: "pw-historical-remaining-1", status: "Осталось" },
          { id: "pw-historical-remaining-2", status: "Осталось" }
        ]
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  let alertMessage = "";
  let promptCount = 0;
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") {
      promptCount += 1;
      await dialog.accept(promptCount === 1 ? "10.01.2025" : "12.01.2025");
    } else {
      alertMessage = dialog.message();
      await dialog.accept();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical-transfer-limit"]').click();
  await page.locator("#showPackageHistory").click();
  await page.locator("#packageHistoryList summary").click();
  await page.locator('[data-hist-add-transfer="pw-historical-transfer-limit-package"]').click();

  expect(promptCount).toBe(2);
  expect(alertMessage).toContain("перенесённых занятий не может превышать");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const pkg = saved.students[0].packages[0];
  expect(pkg.transferRecords).toEqual([]);
  expect(pkg.remainingLessons).toHaveLength(2);
});

test("исторический абонемент нельзя сохранить, если проведённые и сгоревшие превышают общее количество", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-historical-validation",
      name: "Тест проверки исторического абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleStartDate: "01.01.2025",
      scheduleVersions: [],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12],
    appSettings: { historyPackageMode: "detailed" }
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  let alertText = "";
  page.on("dialog", async dialog => {
    alertText = dialog.message();
    await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical-validation"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill("06.01.2025");
  await page.locator("#histLastDate").fill("01.02.2025");
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#histSize").fill("8");
  await page.locator("#histPrice").fill("8000");  await page.locator("#histCompleted").fill("8");
  await page.locator("#histBurnedCount").fill("1");
  await page.locator("#saveHistoricalPackage").click();
  expect(alertText).toContain("не могут превышать");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages).toHaveLength(0);
});


test("эмодзи ученика выводится как текст, а не как HTML", async ({ page }) => {
  const monday = localDate(mondayOfCurrentWeek());
  const maliciousEmoji = '<img src=x onerror=alert(1)>';
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-emoji-escape",
      name: "Проверка экранирования",
      emoji: maliciousEmoji,
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule,
      scheduleStartDate: monday,
      scheduleVersions: [{ from: monday, schedule }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  const lessonCard = page.locator('.lesson-card[data-open-lesson^="lesson-pw-emoji-escape"]');
  await expect(lessonCard).toHaveCount(1);
  await expect(lessonCard.locator("img")).toHaveCount(0);
  await expect(lessonCard.locator("strong")).toContainText(maliciousEmoji);

  await page.getByRole("button", { name: "Ученики" }).click();
  const studentCard = page.locator('[data-student-id="pw-emoji-escape"]');
  await expect(studentCard.locator("img")).toHaveCount(0);
  await expect(studentCard.locator("strong")).toContainText(maliciousEmoji);
});

test("приложение не запускается и не перезаписывает данные, если браузер запрещает чтение хранилища", async ({ page }) => {
  await page.addInitScript(() => {
    const originalSetItem = Storage.prototype.setItem;
    const originalGetItem = Storage.prototype.getItem;
    originalSetItem.call(localStorage, "teacherCabinetDataV1", JSON.stringify({
      version: 1, students: [{ id: "preserved", name: "Сохранённая запись" }]
    }));
    window.__originalStorageGetItem = originalGetItem;
    window.__storageWrites = [];
    Storage.prototype.getItem = function(key) {
      if (key === "teacherCabinetDataV1") {
        const error = new Error("SecurityError");
        error.name = "SecurityError";
        throw error;
      }
      return originalGetItem.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      window.__storageWrites.push(key);
      return originalSetItem.call(this, key, value);
    };
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Не удалось получить доступ к сохранённым данным" })).toBeVisible();
  await expect(page.locator(".account-link")).toHaveCount(0);

  const state = await page.evaluate(() => ({
    raw: window.__originalStorageGetItem.call(localStorage, "teacherCabinetDataV1"),
    writes: window.__storageWrites
  }));
  expect(JSON.parse(state.raw).students[0].name).toBe("Сохранённая запись");
  expect(state.writes).toEqual([]);
});

test("приложение предупреждает, если браузер не сохраняет данные аккаунта", async ({ page }) => {
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), valeriaFixture());
  await page.goto("/");
  await page.locator(".account-link").click();
  await expect(page.locator("#account")).toBeVisible();

  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "teacherCabinetDataV1") {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      return originalSetItem.call(this, key, value);
    };
  });

  await page.locator("#firstName").fill("Несохранённое имя");
  let dialogMessage = "";
  page.once("dialog", async dialog => {
    dialogMessage = dialog.message();
    await dialog.accept();
  });
  await page.locator("#saveAccount").click();
  expect(dialogMessage).toContain("Не удалось сохранить изменения");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.account?.firstName).not.toBe("Несохранённое имя");
  await expect(page.locator("#sideName")).toHaveText("Имя Фамилия");
  await expect(page.locator("#firstName")).toHaveValue("Имя");
});

test("данные аккаунта преподавателя сохраняются после перезагрузки", async ({ page }) => {
  await page.goto("/");
  await page.locator(".account-link").click();
  await page.locator("#firstName").fill("Анна");
  await page.locator("#lastName").fill("Примерова");
  await page.locator(".emoji-choice").filter({ hasText: "🌿" }).click();
  await page.locator("#saveAccount").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.account).toMatchObject({
    firstName: "Анна",
    lastName: "Примерова",
    avatarEmoji: "🌿",
    photoDataUrl: ""
  });
  await expect(page.locator("#sideName")).toHaveText("Анна Примерова");
  await expect(page.locator("#sideAvatar")).toHaveText("🌿");

  await page.reload();
  await expect(page.locator("#sideName")).toHaveText("Анна Примерова");
  await expect(page.locator("#firstName")).toHaveValue("Анна");
  await expect(page.locator("#lastName")).toHaveValue("Примерова");
  await expect(page.locator("#sideAvatar")).toHaveText("🌿");

  await page.locator(".account-link").click();
  await expect(page.locator("#account")).toBeVisible();
  await page.locator("#photoInput").setInputFiles({
    name: "avatar.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p6sAAAAASUVORK5CYII=", "base64")
  });
  await expect(page.locator("#accountAvatar img")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await page.locator("#saveAccount").click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.account.photoDataUrl).toMatch(/^data:image\/png;base64,/);

  await page.reload();
  await expect(page.locator("#sideAvatar img")).toHaveAttribute("src", /^data:image\/png;base64,/);
});


test("повреждённые сохранённые данные копируются в резерв и не затираются без согласия", async ({ page }) => {
  const damaged = "{ broken json";
  await page.addInitScript(raw => {
    localStorage.setItem("teacherCabinetDataV1", raw);
  }, damaged);
  let dialogMessage = "";
  page.once("dialog", async dialog => {
    dialogMessage = dialog.message();
    await dialog.dismiss();
  });

  await page.goto("/");
  expect(dialogMessage).toContain("файл повреждён");
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(damaged);
  expect(storage.backup).toBe(damaged);
});

test("при неизвестной версии можно начать заново, сохранив исходную запись", async ({ page }) => {
  const unsupported = JSON.stringify({ version: 99, students: [{ id: "future", name: "Future" }] });
  await page.addInitScript(raw => {
    localStorage.setItem("teacherCabinetDataV1", raw);
  }, unsupported);
  page.once("dialog", dialog => dialog.accept());

  await page.goto("/");
  await expect(page.locator("#home")).toBeVisible();
  const storage = await page.evaluate(() => ({
    current: JSON.parse(localStorage.getItem("teacherCabinetDataV1")),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.backup).toBe(unsupported);
  expect(storage.current.version).toBe(1);
  expect(storage.current.students).toHaveLength(1);
  expect(storage.current.students[0].id).toBe("valeria");
});

test("некорректная структура данных блокирует загрузку до решения преподавателя", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{ id: "bad-student", name: "Некорректная запись", schedule: "not-an-array" }],
    lessons: [],
    vacations: [],
    workdays: ["Пн"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => {
    localStorage.setItem("teacherCabinetDataV1", raw);
  }, invalid);
  let dialogMessage = "";
  page.once("dialog", async dialog => {
    dialogMessage = dialog.message();
    await dialog.accept();
  });

  await page.goto("/");
  expect(dialogMessage).toContain("некорректная запись");
  await expect(page.locator("#home")).toBeVisible();
  const storage = await page.evaluate(() => ({
    current: JSON.parse(localStorage.getItem("teacherCabinetDataV1")),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.backup).toBe(invalid);
  expect(storage.current.students[0].id).toBe("valeria");
});


test("повреждённая версия расписания внутри ученика выявляется до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "nested-bad-schedule",
      name: "Проверка вложенного расписания",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      scheduleVersions: [{ from: "06.01.2025", schedule: [{ day: "Пн", start: "не время", end: "12:00" }] }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});

test("некорректный статус и несогласованные дни ученика выявляются до загрузки", async ({ page }) => {
  const cases = [
    {
      id: "invalid-student-status",
      student: {
        id: "invalid-status",
        name: "Проверка статуса",
        status: "Удалён",
        days: ["Пн"],
        frequency: 1,
        packageSize: 8,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
        packages: []
      }
    },
    {
      id: "invalid-student-days",
      student: {
        id: "invalid-days",
        name: "Проверка дней",
        status: "Активный",
        days: ["Пн", "Пн"],
        frequency: 2,
        packageSize: 8,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
        packages: []
      }
    }
  ];
  for (const item of cases) {
    const invalid = JSON.stringify({
      version: 1,
      students: [item.student],
      lessons: [],
      vacations: [],
      workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
      packageOptions: [8, 12]
    });
    const target = item === cases[0] ? page : await page.context().newPage();
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain("расписании или абонементе");
    const storage = await target.evaluate(() => ({
      current: localStorage.getItem("teacherCabinetDataV1"),
      backups: Object.keys(localStorage)
        .filter(key => key === "teacherCabinetDataV1.backup" || key.startsWith("teacherCabinetDataV1.backup."))
        .map(key => localStorage.getItem(key))
    }));
    expect(storage.current).toBe(invalid);
    expect(storage.backups).toContain(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});

test("отрицательные счётчики и стоимость абонемента выявляются до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "broken-package-counts",
      name: "Проверка чисел абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "broken-numbers",
        status: "Исторический",
        historical: true,
        size: 8,
        price: -100,
        completedCount: -1,
        burnedCount: 0,
        transferredCount: 0,
        remainingLessons: []
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});

test("неизвестный статус абонемента выявляется до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "unknown-package-status",
      name: "Проверка статуса абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "package-with-unknown-status",
        status: "Отменён",
        size: 8,
        price: 1000
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});

test("перенос остатка исторического абонемента с некорректной датой выявляется до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "broken-historical-transfer",
      name: "Проверка переноса",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "historical-broken-transfer",
        status: "Исторический",
        historical: true,
        size: 3,
        completedCount: 0,
        burnedCount: 0,
        remainingLessons: [{
          id: "remaining-1",
          status: "Перенести на",
          date: "не дата",
          start: "13:00",
          end: "14:00"
        }]
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});

test("занятие без обязательного времени выявляется до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "valeria",
      name: "Валерия",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: []
    }],
    lessons: [{
      id: "broken-lesson",
      studentId: "valeria",
      date: "06.01.2025",
      end: "12:00",
      originalDate: "06.01.2025",
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("истории занятий");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});

test("повреждённая структура исторического абонемента выявляется до загрузки", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "nested-bad-package",
      name: "Проверка вложенного абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "broken-package",
        status: "Исторический",
        historical: true,
        size: 8,
        completedCount: 2,
        burnedDates: [],
        transferRecords: [{ originalDate: "06.01.2025", actualDate: "не дата" }],
        remainingLessons: []
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  const storage = await page.evaluate(() => ({
    current: localStorage.getItem("teacherCabinetDataV1"),
    backup: localStorage.getItem("teacherCabinetDataV1.backup")
  }));
  expect(storage.current).toBe(invalid);
  expect(storage.backup).toBe(invalid);
});


test("разные повреждённые записи получают отдельные резервные копии", async ({ page }) => {
  const first = "{ first damaged json";
  const second = "{ second damaged json";
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), first);
  page.once("dialog", dialog => dialog.dismiss());
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Скачать резервную копию" })).toBeVisible();

  await page.evaluate(raw => localStorage.setItem("teacherCabinetDataV1", raw), second);
  const secondPage = await page.context().newPage();
  secondPage.once("dialog", dialog => dialog.dismiss());
  await secondPage.goto("/");
  await expect(secondPage.getByRole("button", { name: "Скачать резервную копию" })).toBeVisible();

  const backups = await secondPage.evaluate(() => ({
    first: localStorage.getItem("teacherCabinetDataV1.backup"),
    second: localStorage.getItem("teacherCabinetDataV1.backup.1"),
    source: localStorage.getItem("teacherCabinetDataV1")
  }));
  expect(backups.first).toBe(first);
  expect(backups.second).toBe(second);
  expect(backups.source).toBe(second);

  const downloadPromise = secondPage.waitForEvent("download");
  await secondPage.getByRole("button", { name: "Скачать резервную копию" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("teacher-cabinet-backup.json");
});


test("повторяющиеся дни расписания, нарушенный порядок версий и неизвестный статус занятия выявляются до загрузки", async ({ page }) => {
  const validSchedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const cases = [
    {
      student: {
        id: "duplicate-schedule-day",
        name: "Повтор дня",
        status: "Активный",
        days: ["Пн", "Вт"],
        frequency: 2,
        packageSize: 8,
        schedule: [
          { day: "Пн", start: "11:00", end: "12:00" },
          { day: "Пн", start: "13:00", end: "14:00" }
        ]
      },
      lessons: []
    },
    {
      student: {
        id: "unordered-schedule-versions",
        name: "Порядок версий",
        status: "Активный",
        days: ["Пн"],
        frequency: 1,
        packageSize: 8,
        schedule: validSchedule,
        scheduleVersions: [
          { from: "02.02.2026", schedule: validSchedule },
          { from: "05.01.2026", schedule: validSchedule }
        ]
      },
      lessons: []
    },
    {
      student: {
        id: "unknown-lesson-status",
        name: "Статус занятия",
        status: "Активный",
        days: ["Пн"],
        frequency: 1,
        packageSize: 8,
        schedule: validSchedule
      },
      lessons: [{
        id: "invalid-lesson-status",
        studentId: "unknown-lesson-status",
        date: "02.02.2026",
        start: "11:00",
        end: "12:00",
        status: "Отменено"
      }]
    }
  ];

  for (const [index, item] of cases.entries()) {
    const target = index === 0 ? page : await page.context().newPage();
    const invalid = JSON.stringify({
      version: 1,
      students: [item.student],
      lessons: item.lessons,
      vacations: [],
      workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
      packageOptions: [8, 12]
    });
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain(index === 2 ? "истории занятий" : "расписании или абонементе");
    expect(await target.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});


test("повторяющиеся идентификаторы учеников, абонементов и занятий выявляются до загрузки", async ({ page }) => {
  const baseStudent = {
    id: "duplicate-check-student", name: "Проверка идентификаторов", status: "Активный",
    days: ["Пн"], frequency: 1, packageSize: 8,
    schedule: [{ day: "Пн", start: "11:00", end: "12:00" }]
  };
  const cases = [
    {
      students: [{ ...baseStudent }, { ...baseStudent }], lessons: [],
      expected: "повторяющиеся идентификаторы"
    },
    {
      students: [{ ...baseStudent, packages: [
        { id: "same-package", status: "Активный", size: 8 },
        { id: "same-package", status: "Завершён", size: 8 }
      ] }], lessons: [], expected: "некорректная запись"
    },
    {
      students: [{ ...baseStudent }], lessons: [
        { id: "same-lesson", studentId: baseStudent.id, date: "02.02.2026", start: "11:00", end: "12:00" },
        { id: "same-lesson", studentId: baseStudent.id, date: "09.02.2026", start: "11:00", end: "12:00" }
      ], expected: "повторяющиеся идентификаторы"
    }
  ];
  for (const [index, item] of cases.entries()) {
    const target = index === 0 ? page : await page.context().newPage();
    const invalid = JSON.stringify({
      version: 1, students: item.students, lessons: item.lessons, vacations: [],
      workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
    });
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain(item.expected);
    expect(await target.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});


test("ссылки занятий на учеников и абонементы проверяются до загрузки", async ({ page }) => {
  const student = (id, packages = []) => ({
    id, name: "Проверка связей", status: "Активный",
    days: ["Пн"], frequency: 1, packageSize: 8,
    schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
    packages
  });
  const lesson = (studentId, packageId) => ({
    id: "lesson-link-check", studentId, ...(packageId ? { packageId } : {}),
    date: "02.02.2026", start: "11:00", end: "12:00",
    originalDate: "02.02.2026", originalStart: "11:00", originalEnd: "12:00",
    status: "Не отмечено"
  });
  const regularPackage = id => ({ id, status: "Активный", size: 8 });
  const cases = [
    {
      students: [student("known-student")],
      lessons: [lesson("missing-student")],
      expected: "ссылка на отсутствующего ученика или абонемент"
    },
    {
      students: [student("known-student", [regularPackage("existing-package")])],
      lessons: [lesson("known-student", "missing-package")],
      expected: "ссылка на отсутствующего ученика или абонемент"
    },
    {
      students: [
        student("owner-a", [regularPackage("package-owned-by-a")]),
        student("owner-b")
      ],
      lessons: [lesson("owner-b", "package-owned-by-a")],
      expected: "ссылка на отсутствующего ученика или абонемент"
    },
    {
      students: [
        student("student-a", [regularPackage("duplicate-global-package")]),
        student("student-b", [regularPackage("duplicate-global-package")])
      ],
      lessons: [],
      expected: "повторяющиеся идентификаторы"
    },
    {
      students: [student("remaining-owner", [{
        id: "historical-package", status: "Исторический", historical: true, size: 3,
        remainingLessons: [
          { id: "same-remaining", status: "Осталось" },
          { id: "same-remaining", status: "Осталось" }
        ]
      }])],
      lessons: [],
      expected: "некорректная запись"
    }
  ];
  for (const [index, item] of cases.entries()) {
    const target = index === 0 ? page : await page.context().newPage();
    const invalid = JSON.stringify({
      version: 1, students: item.students, lessons: item.lessons,
      vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
    });
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain(item.expected);
    expect(await target.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});


test("некорректные даты начала расписания, истории и паузы выявляются до загрузки", async ({ page }) => {
  const cases = [
    { scheduleStartDate: "30.02.2026" },
    { historyStartDate: "вчера" },
    { pauseStartDate: "01.13.2026" }
  ];
  for (const [index, fields] of cases.entries()) {
    const target = index === 0 ? page : await page.context().newPage();
    const invalid = JSON.stringify({
      version: 1,
      students: [{
        id: "invalid-student-dates-" + index,
        name: "Проверка дат расписания",
        status: "Активный",
        days: ["Пн"],
        frequency: 1,
        packageSize: 8,
        schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
        packages: [],
        ...fields
      }],
      lessons: [],
      vacations: [],
      workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
      packageOptions: [8, 12]
    });
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain("расписании или абонементе");
    expect(await target.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});


test("некорректный исходный интервал перенесённого занятия выявляется до загрузки", async ({ page }) => {
  const baseStudent = {
    id: "original-time-check",
    name: "Проверка исходного времени",
    status: "Активный",
    days: ["Пн"],
    frequency: 1,
    packageSize: 8,
    schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
    packages: []
  };
  const cases = [
    { originalStart: "11:00" },
    { originalStart: "13:00", originalEnd: "12:00" }
  ];
  for (const [index, fields] of cases.entries()) {
    const target = index === 0 ? page : await page.context().newPage();
    const invalid = JSON.stringify({
      version: 1,
      students: [baseStudent],
      lessons: [{
        id: "invalid-original-time-" + index,
        studentId: baseStudent.id,
        date: "02.02.2026",
        start: "13:00",
        end: "14:00",
        originalDate: "02.02.2026",
        ...fields,
        status: "Перенесено"
      }],
      vacations: [],
      workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
      packageOptions: [8, 12]
    });
    await target.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    target.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
    await target.goto("/");
    expect(message).toContain("истории занятий");
    expect(await target.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
    await expect(target.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  }
});


test("периоды паузы должны быть сохранены в хронологическом порядке", async ({ page }) => {
  const invalid = JSON.stringify({
    version: 1,
    students: [{
      id: "unordered-pause-periods",
      name: "Проверка периодов паузы",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [],
      pausePeriods: [
        { from: "10.03.2026", to: "12.03.2026" },
        { from: "10.02.2026", to: "12.02.2026" }
      ]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  });
  await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.dismiss(); });
  await page.goto("/");
  expect(message).toContain("расписании или абонементе");
  expect(await page.evaluate(() => localStorage.getItem("teacherCabinetDataV1"))).toBe(invalid);
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
});


test("активный ученик без расписания после паузы сохраняется и загружается повторно", async ({ page }) => {
  const today = offsetDate(0);
  const oldDate = offsetDate(-30);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-no-restore",
      name: "Пауза без восстановления",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: oldDate,
      historyStartDate: oldDate,
      scheduleVersions: [{ from: oldDate, schedule }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("начала паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "confirm" && dialog.message().includes("Восстановить прежнее расписание")) {
      await dialog.dismiss();
    } else {
      await dialog.accept();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-no-restore"]').click();
  await page.locator("#studentStatus").selectOption("На паузе");
  await expect(page.locator("#studentStatus")).toHaveValue("На паузе");
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("Активный");

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students.find(item => item.id === "pw-pause-no-restore");
  expect(student.status).toBe("Активный");
  expect(student.frequency).toBe(0);
  expect(student.days).toEqual([]);
  expect(student.schedule).toEqual([]);
  expect(student.scheduleRestorePending).toBe(false);
  expect(student.scheduleVersions.at(-1)).toEqual({ from: today, schedule: [] });

  await page.reload();
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-no-restore"]').click();
  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(0);

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  student = saved.students.find(item => item.id === "pw-pause-no-restore");
  expect(student.status).toBe("Активный");
  expect(student.frequency).toBe(0);
});



test("пауза с началом и окончанием в один день не продлевает абонемент", async ({ page }) => {
  const today = offsetDate(0);
  const baseEndDate = offsetDate(20);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-same-day-pause",
      name: "Пауза в один день",
      status: "На паузе",
      pauseStartDate: today,
      pauseScheduleSnapshot: schedule,
      days: [],
      frequency: 0,
      packageSize: 8,
      schedule: [],
      scheduleStartDate: today,
      scheduleVersions: [{ from: today, schedule: [] }],
      packages: [{
        id: "pw-same-day-package",
        size: 8,
        status: "Активный",
        firstLessonDate: offsetDate(-10),
        baseEndDate,
        endDate: baseEndDate,
        pauseExtensionDays: 0,
        schedule
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "confirm" && dialog.message().includes("Восстановить прежнее расписание")) {
      await dialog.dismiss();
    } else {
      await dialog.accept();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-same-day-pause"]').click();
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("Активный");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-same-day-pause");
  expect(student.pausePeriods).toEqual([{ from: today, to: today }]);
  expect(student.status).toBe("Активный");
  expect(student.schedule).toEqual([]);  expect(student.scheduleRestorePending).toBe(false);
  expect(student.packages[0].pauseExtensionDays).toBe(0);
  expect(student.packages[0].endDate).toBe(baseEndDate);
});


test("при начале паузы восстанавливается расписание, действовавшее на дату паузы, а не будущая версия", async ({ page }) => {
  const today = offsetDate(0);
  const oldSchedule = [
    { day: "Пн", start: "10:00", end: "11:00" },
    { day: "Чт", start: "10:00", end: "11:00" }
  ];
  const futureSchedule = [
    { day: "Вт", start: "15:00", end: "16:00" },
    { day: "Пт", start: "15:00", end: "16:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-future-version",
      name: "Проверка будущей версии",
      status: "Активный",
      days: ["Вт", "Пт"],
      frequency: 2,
      packageSize: 8,
      schedule: futureSchedule,
      scheduleStartDate: offsetDate(5),
      historyStartDate: offsetDate(-30),
      scheduleVersions: [
        { from: offsetDate(-30), schedule: oldSchedule },
        { from: offsetDate(5), schedule: futureSchedule }
      ]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("начала паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "prompt" && dialog.message().includes("первого занятия после паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "confirm") {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-future-version"]').click();
  await page.locator("#studentStatus").selectOption("На паузе");
  await page.locator("#studentStatus").selectOption("Активный");

  const restoredDays = await page.locator("#studentScheduleEditor [data-schedule-day-trigger]").evaluateAll(nodes => nodes.map(node => node.dataset.selectedDay));
  expect(restoredDays).toEqual(["Пн", "Чт"]);
  const restoredTimes = await page.locator("#studentScheduleEditor [data-schedule-start]").evaluateAll(nodes => nodes.map(node => node.value));
  expect(restoredTimes).toEqual(["10:00", "10:00"]);
});


test("повторный перенос занятия из карточки абонемента сохраняет исходные дату и время и последний перенос", async ({ page }) => {
  const today = offsetDate(0);
  const originalDate = offsetDate(-1);
  const firstTransferDate = offsetDate(6);
  const secondTransferDate = offsetDate(13);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(originalDate).getDay()];
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-repeat-transfer",
      name: "Проверка повторного переноса",
      status: "Активный",
      days: [day],
      frequency: 1,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{
        id: "pw-repeat-transfer-package",
        size: 8,
        status: "Активный",
        firstLessonDate: originalDate,
        baseEndDate: offsetDate(39),
        endDate: offsetDate(39),
        schedule
      }]
    }],
    lessons: [{
      id: "pw-repeat-transfer-lesson",
      studentId: "pw-repeat-transfer",
      packageId: "pw-repeat-transfer-package",
      date: originalDate,
      start: "11:00",
      end: "12:00",
      originalDate,
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-repeat-transfer"]').click();

  const transferWarnings = [];
  const acceptTransferWarnings = async dialog => {
    transferWarnings.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  };
  page.on("dialog", acceptTransferWarnings);
  await confirmPackageTransfer(page, "pw-repeat-transfer-lesson", firstTransferDate);
  await confirmPackageTransfer(page, "pw-repeat-transfer-lesson", secondTransferDate);
  page.off("dialog", acceptTransferWarnings);
  expect(transferWarnings).toHaveLength(0);

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let lesson = saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson");
  expect(lesson.date).toBe(secondTransferDate);
  expect(saved.students.find(item => item.id === "pw-repeat-transfer").packages[0].transferEvents).toHaveLength(1);
  const secondMovedDate = parseDateValue(secondTransferDate);

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  lesson = saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson");
  expect(lesson).toMatchObject({
    date: localDate(secondMovedDate),
    start: "11:00",
    end: "12:00",
    originalDate,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Перенесено"
  });
  expect(saved.students.find(item => item.id === "pw-repeat-transfer").packages[0].transferEvents).toHaveLength(1);

  await confirmPackageTransfer(page, "pw-repeat-transfer-lesson", originalDate);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  lesson = saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson");
  expect(lesson.date).toBe(originalDate);
  expect(lesson.status).toBe("Не отмечено");
  expect(saved.students.find(item => item.id === "pw-repeat-transfer").packages[0].transferEvents).toHaveLength(0);

  const freshTransferDate = offsetDate(20);
  await confirmPackageTransfer(page, "pw-repeat-transfer-lesson", freshTransferDate);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-repeat-transfer").packages[0].transferEvents).toHaveLength(1);
  expect(saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson").date).toBe(freshTransferDate);

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  lesson = saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson");
  expect(lesson).toMatchObject({
    date: freshTransferDate,
    start: "11:00",
    end: "12:00",
    originalDate,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Перенесено"
  });

  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-repeat-transfer"]').click();
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Проведено");
  const row = page.locator('[data-package-row="pw-repeat-transfer-lesson"]');
  const actualDateText = parseDateValue(freshTransferDate).toLocaleDateString("ru-RU");
  await expect(row).toContainText(actualDateText);
  await expect(row).not.toContainText("→");
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Сгорело");
  await expect(row).toContainText(actualDateText);
  await expect(row).not.toContainText("→");

});


test("перенос из карточки абонемента блокируется при пересечении с другим разовым занятием", async ({ page }) => {
  const lessonDate = offsetDate(-1);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(lessonDate).getDay()];
  const targetDate = offsetDate(6);
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [
      {
        id: "pw-overlap-owner",
        name: "Ученик переноса",
        status: "Активный",
        days: [day],
        frequency: 1,
        packageSize: 8,
        schedule,
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{ from: offsetDate(-30), schedule }],
        packages: [{
          id: "pw-overlap-package",
          size: 8,
          status: "Активный",
          firstLessonDate: lessonDate,
          baseEndDate: offsetDate(39),
          endDate: offsetDate(39),
          schedule
        }]
      },
      {
        id: "pw-overlap-other",
        name: "Другой ученик",
        status: "Активный",
        days: [],
        frequency: 0,
        packageSize: 8,
        schedule: [],
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{ from: offsetDate(-30), schedule: [] }],
        packages: []
      }
    ],
    lessons: [
      {
        id: "pw-overlap-moving",
        studentId: "pw-overlap-owner",
        packageId: "pw-overlap-package",
        date: lessonDate,
        start: "11:00",
        end: "12:00",
        originalDate: lessonDate,
        originalStart: "11:00",
        originalEnd: "12:00",
        status: "Не отмечено"
      },
      {
        id: "pw-overlap-existing",
        studentId: "pw-overlap-other",
        date: targetDate,
        start: "11:00",
        end: "12:00",
        originalDate: targetDate,
        originalStart: "11:00",
        originalEnd: "12:00",
        status: "Не отмечено"
      }
    ],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-overlap-owner"]').click();
  let conflictMessage = "";
  page.once("dialog", async dialog => { conflictMessage = dialog.message(); await dialog.accept(); });
  await choosePackageStatus(page, "pw-overlap-moving", "Перенести на");
  await page.locator('[data-transfer-reason="pw-overlap-moving"]').selectOption("Перенос");
  const transferDate = page.locator('[data-transfer-date-input="pw-overlap-moving"]');
  await expect(transferDate).toBeVisible();
  await transferDate.fill(displayDate(targetDate));
  await page.locator('[data-confirm-package-transfer="pw-overlap-moving"]').click();
  expect(conflictMessage).toContain("свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moving = saved.lessons.find(item => item.id === "pw-overlap-moving");
  expect(moving).toMatchObject({
    date: lessonDate,
    start: "11:00",
    end: "12:00",
    status: "Не отмечено"
  });
});


test("при конфликте времени расчёт абонемента пропускает дату и продолжает по следующему дню", async ({ page }) => {
  const firstDate = nextMonday();
  const blockedTransferDate = new Date(parseDateValue(firstDate));
  blockedTransferDate.setDate(blockedTransferDate.getDate() + 3);
  const blockedTransferDateValue = localDate(blockedTransferDate);
  const fixture = { version: 1, students: [
    { id: "pw-package-owner", name: "Ученик нового абонемента", status: "Активный", lessonDuration: 60, days: ["Пн", "Чт"], frequency: 2, packageSize: 8,
      schedule: [{ day: "Пн", start: "10:00", end: "11:00" }, { day: "Чт", start: "10:00", end: "11:00" }],
      scheduleStartDate: offsetDate(365), scheduleVersions: [{ from: offsetDate(365), schedule: [{ day: "Пн", start: "10:00", end: "11:00" }, { day: "Чт", start: "10:00", end: "11:00" }] }], packages: [] },
    { id: "pw-package-other", name: "Другой ученик", status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
      schedule: [{ day: "Пн", start: "13:00", end: "14:00" }], scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: [{ day: "Пн", start: "13:00", end: "14:00" }] }], packages: [] }
  ], lessons: [{ id: "pw-existing-transferred", studentId: "pw-package-owner", date: blockedTransferDateValue, originalDate: offsetDate(-2), start: "13:00", end: "14:00", originalStart: "13:00", originalEnd: "14:00", status: "Перенесено" }], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12] };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => { await dialog.accept(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-owner"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("60");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("13:00");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(1).fill("13:00");
  await page.locator("#calculatePackageDates").click();
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#saveNewPackage").click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-owner");
  const lessons = saved.lessons.filter(item => item.packageId === student.packages[0].id);
  expect(lessons).toHaveLength(8);
  expect(lessons[0].date).not.toBe(firstDate);
  expect(lessons.some(item => item.date === blockedTransferDateValue)).toBe(false);
  expect(lessons.every(item => item.start === "13:00" && item.end === "14:00")).toBe(true);
  expect(lessons.every(item => ["Пн", "Чт"].includes(["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(item.date).getDay()]))).toBe(true);
});

test("если все возможные даты конфликтуют, абонемент не сохраняется частично", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [{ day: "Пн", start: "13:00", end: "14:00" }, { day: "Чт", start: "13:00", end: "14:00" }];
  const fixture = { version: 1, students: [
    { id: "pw-package-blocked", name: "Ученик", status: "Активный", lessonDuration: 60, days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule,
      scheduleStartDate: offsetDate(365), scheduleVersions: [{ from: offsetDate(365), schedule }], packages: [] },
    { id: "pw-package-blocker", name: "Другой ученик", status: "Активный", days: ["Пн"], frequency: 1, packageSize: 8,
      schedule: [{ day: "Пн", start: "13:00", end: "14:00" }], scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: [{ day: "Пн", start: "13:00", end: "14:00" }] }], packages: [] }
  ], lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12] };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  let alertText = "";
  page.on("dialog", async dialog => { alertText = dialog.message(); await dialog.accept(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-blocked"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#newPackageDuration").fill("1");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("13:00");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(1).fill("13:00");
  await page.locator("#calculatePackageDates").click();
  expect(alertText).toContain("Не удалось разместить все 8 занятий");
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-package-blocked").packages).toHaveLength(0);
  expect(saved.lessons.filter(item => item.studentId === "pw-package-blocked")).toHaveLength(0);
});

test("первоначальный расчёт пропускает отпуск и продлевает срок на его календарные дни", async ({ page }) => {
  const firstDate = nextMonday();
  const vacationEnd = new Date(parseDateValue(firstDate)); vacationEnd.setDate(vacationEnd.getDate() + 1);
  const baseEnd = new Date(parseDateValue(firstDate)); baseEnd.setDate(baseEnd.getDate() + 39);
  const extendedEnd = new Date(baseEnd); extendedEnd.setDate(extendedEnd.getDate() + 2);
  const schedule = [{ day: "Пн", start: "10:00", end: "11:00" }, { day: "Чт", start: "10:00", end: "11:00" }];
  const fixture = { version: 1, students: [{
    id: "pw-package-vacation", name: "Ученик", status: "Активный", lessonDuration: 60, days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule,
    scheduleStartDate: offsetDate(365), scheduleVersions: [{ from: offsetDate(365), schedule }], packages: []
  }], lessons: [], vacations: [{ from: firstDate, to: localDate(vacationEnd) }],
  workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12] };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => { await dialog.accept(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-vacation"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#calculatePackageDates").click();
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#saveNewPackage").click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-vacation");
  const pkg = student.packages[0];
  const lessons = saved.lessons.filter(item => item.packageId === pkg.id);
  expect(lessons).toHaveLength(8);
  expect(lessons.every(item => compareDateValues(item.date, firstDate) < 0 || compareDateValues(item.date, localDate(vacationEnd)) > 0)).toBe(true);
  expect(pkg.baseEndDate).toBe(localDate(baseEnd));
  expect(pkg.endDate).toBe(localDate(extendedEnd));
});


test("сохранение нового абонемента не допускает отрицательную стоимость", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "10:00", end: "11:00" },
    { day: "Чт", start: "10:00", end: "11:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-negative-package-price",
      name: "Проверка стоимости",
      status: "Активный",
      lessonDuration: 60,
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  let alertText = "";
  page.on("dialog", async dialog => { alertText = dialog.message(); await dialog.accept(); });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-negative-package-price"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("60");
  await page.locator("#calculatePackageDates").click();
  await page.locator("#newPackagePrice").fill("-1");
  await page.locator("#calculatePackageDates").click();
  await page.locator("#saveNewPackage").click();
  expect(alertText).toContain("Стоимость не может быть отрицательной");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-negative-package-price");
  const createdPackage = student.packages.find(item => item.id.startsWith("package-pw-negative-package-price-"));
  expect(createdPackage).toBeUndefined();
});


test("ошибка записи нового абонемента не должна сопровождаться сообщением об успехе", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "10:00", end: "11:00" },
    { day: "Чт", start: "10:00", end: "11:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-save-failure",
      name: "Проверка сохранения",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);

  const messages = [];
  page.on("dialog", async dialog => {
    messages.push(dialog.message());
    await dialog.accept();
  });

  await page.goto("/");
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "teacherCabinetDataV1") {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      return originalSetItem.call(this, key, value);
    };
  });

  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-save-failure"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("60");
  await page.locator("#calculatePackageDates").click();
  await page.locator("#saveNewPackage").click();

  expect(messages[0]).toContain("Не удалось сохранить изменения");
  expect(messages.some(message => message.includes("Абонемент сохранён"))).toBe(false);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-save-failure");
  expect(student.packages).toHaveLength(0);
});


test("период отпуска можно редактировать и удалять с пересчётом срока абонемента", async ({ page }) => {
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const packageRecord = {
    id: "pw-vacation-edit-package",
    number: 1,
    size: 8,
    status: "Активный",
    firstLessonDate: "01.12.2026",
    baseEndDate: "09.01.2027",
    endDate: "09.01.2027",
    pauseExtensionDays: 0,
    schedule
  };
  const fixture = valeriaFixture({ packages: [packageRecord] });
  // This test checks vacation editing only; prevent the default recurring schedule
  // from creating a lesson that triggers the app's startup vacation-conflict dialog.
  fixture.students[0].schedule = [];
  fixture.students[0].scheduleStartDate = "";
  fixture.students[0].scheduleVersions = [];
  fixture.students[0].days = [];
  fixture.students[0].frequency = 0;
  fixture.vacations = [
    { from: "10.12.2026", to: "12.12.2026" },
    { from: "20.12.2026", to: "21.12.2026" }
  ];
  const messages = [];
  page.on("dialog", async dialog => {
    messages.push(dialog.message());
    await dialog.accept();
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.locator('[data-page="settings"]').click();

  await expect(page.locator("#vacationList")).toContainText("10.12.2026 — 12.12.2026");
  await page.locator('[data-edit-vacation="0"]').click();
  await expect(page.locator("#vacFrom")).toHaveValue("10.12.2026");
  await expect(page.locator("#vacTo")).toHaveValue("12.12.2026");
  await expect(page.locator("#addVacation")).toHaveText("Сохранить изменения");
  await expect(page.locator("#cancelVacationEdit")).toBeVisible();

  await page.locator("#vacFrom").fill("20.12.2026");
  await page.locator("#vacTo").fill("22.12.2026");
  await page.locator("#addVacation").click();
  expect(messages.some(message => message.includes("пересекается"))).toBe(true);
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.vacations).toEqual(fixture.vacations);

  await page.locator("#vacFrom").fill("10.12.2026");
  await page.locator("#vacTo").fill("11.12.2026");
  await page.locator("#addVacation").click();
  await expect(page.locator("#addVacation")).toHaveText("Добавить отпуск");
  await expect(page.locator("#cancelVacationEdit")).toBeHidden();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.vacations).toEqual([
    { from: "10.12.2026", to: "11.12.2026" },
    { from: "20.12.2026", to: "21.12.2026" }
  ]);
  expect(saved.students[0].packages[0].endDate).toBe("13.01.2027");

  await page.locator('[data-delete-vacation="0"]').click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.vacations).toEqual([{ from: "20.12.2026", to: "21.12.2026" }]);
  expect(saved.students[0].packages[0].endDate).toBe("11.01.2027");
  await expect(page.locator("#vacationList")).not.toContainText("10.12.2026");
  expect(messages.some(message => message.includes("Удалить период отпуска"))).toBe(true);
});

test("настройки откатываются, если браузер не сохраняет рабочие дни, отпуск и варианты абонементов", async ({ page }) => {
  const messages = [];
  page.on("dialog", async dialog => {
    messages.push(dialog.message());
    await dialog.accept();
  });

  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), valeriaFixture({ packageOptions: [8, 12, 16] }));
  await page.goto("/");
  await page.reload();
  await page.locator('[data-page="settings"]').click();

  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "teacherCabinetDataV1") {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      return originalSetItem.call(this, key, value);
    };
  });

  const workday = page.locator('[data-workday="Вт"]');
  await workday.click();
  await expect(workday).toBeChecked();

  const from = offsetDate(30);
  const to = offsetDate(31);
  await page.locator("#vacFrom").fill(displayDate(from));
  await page.locator("#vacTo").fill(displayDate(to));
  await page.locator("#addVacation").click();
  await expect(page.locator("#vacFrom")).toHaveValue(displayDate(from));
  await expect(page.locator("#vacTo")).toHaveValue(displayDate(to));
  await expect(page.locator("#vacationList")).not.toContainText(parseDateValue(from).toLocaleDateString("ru-RU"));

  const packageInput = page.locator("#newPackageOption");
  await packageInput.fill("20");
  await page.locator("#addPackageOption").click();
  await expect(packageInput).toHaveValue("20");
  await expect(page.locator('[data-remove-package-option="20"]')).toHaveCount(0);

  await page.locator('[data-remove-package-option="16"]').click();
  await expect(page.locator('[data-remove-package-option="16"]')).toHaveCount(1);

  expect(messages).toHaveLength(4);
  expect(messages.every(message => message.includes("Не удалось сохранить изменения"))).toBe(true);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.workdays).toContain("Вт");
  expect(saved.vacations).toHaveLength(0);
  expect(saved.packageOptions).toEqual([8, 12, 16]);
});


test("изменения статуса и переноса урока откатываются при ошибке сохранения", async ({ page }) => {
  const lessonDate = offsetDate(-1);
  const targetDate = offsetDate(6);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(lessonDate).getDay()];
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-lesson-save-rollback", name: "Проверка отката урока", status: "Активный",
      days: [day], frequency: 1, packageSize: 8, schedule,
      scheduleStartDate: offsetDate(-30), historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{ id: "pw-lesson-save-rollback-pkg", number: 1, size: 8, status: "Активный",
        firstLessonDate: offsetDate(-30), baseEndDate: offsetDate(39), endDate: offsetDate(39), schedule }]
    }],
    lessons: [{
      id: "pw-lesson-save-rollback-item", studentId: "pw-lesson-save-rollback",
      packageId: "pw-lesson-save-rollback-pkg", date: lessonDate, start: "11:00", end: "12:00",
      originalDate: lessonDate, originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено"
    }],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  const messages = [];
  page.on("dialog", async dialog => { messages.push(dialog.message()); await dialog.accept(); });
  await page.goto("/");
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "teacherCabinetDataV1") { const error = new Error("QuotaExceededError"); error.name = "QuotaExceededError"; throw error; }
      return originalSetItem.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-lesson-save-rollback"]').click();
  const status = page.locator('[data-package-status="pw-lesson-save-rollback-item"]');
  await choosePackageStatus(page, "pw-lesson-save-rollback-item", "Сгорело");
  await expect(status).toHaveValue("Запланировано");
  await confirmPackageTransfer(page, "pw-lesson-save-rollback-item", targetDate);
  await expect(status).toHaveValue("Запланировано");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0]).toMatchObject({ date: lessonDate, start: "11:00", end: "12:00", status: "Не отмечено" });
  expect(messages.filter(message => message.includes("Не удалось сохранить изменения"))).toHaveLength(2);
});


test("создание ученика не закрывает форму и не добавляет запись при ошибке сохранения", async ({ page }) => {
  const messages = [];
  page.on("dialog", async dialog => { messages.push(dialog.message()); await dialog.accept(); });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), valeriaFixture());
  await page.goto("/");
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "teacherCabinetDataV1") { const error = new Error("QuotaExceededError"); error.name = "QuotaExceededError"; throw error; }
      return originalSetItem.call(this, key, value);
    };
  });
  await page.locator('[data-page="students"]').click();
  await page.locator("#addStudentButton").click();
  await page.locator("#newStudentName").fill("Тест сохранения");
  await page.getByRole("button", { name: "Создать ученика" }).click();
  await expect(page.locator("#studentModal")).toHaveClass(/open/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.map(student => student.id)).toEqual(["valeria"]);
  expect(messages.some(message => message.includes("Не удалось сохранить изменения"))).toBe(true);
});


test("обычное расписание сохраняется с выбранной даты и не меняет завершённые и пакетные занятия", async ({ page }) => {
  const effectiveDate = offsetDate(2);
  const oldSchedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const newSchedule = [
    { day: "Вт", start: "15:00", end: "16:00" },
    { day: "Пт", start: "15:00", end: "16:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-save-student-schedule",
      name: "Проверка сохранения расписания",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule: oldSchedule,
      scheduleStartDate: offsetDate(-30),
      historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: oldSchedule }],
      packages: [{ id: "pw-schedule-package", size: 8, status: "Активный", firstLessonDate: offsetDate(-10), endDate: offsetDate(30), schedule: oldSchedule }]
    }],
    lessons: [
      { id: "pw-schedule-before", studentId: "pw-save-student-schedule", date: offsetDate(1), start: "11:00", end: "12:00", status: "Не отмечено" },
      { id: "pw-schedule-planned", studentId: "pw-save-student-schedule", date: effectiveDate, start: "11:00", end: "12:00", status: "Не отмечено" },
      { id: "pw-schedule-transferred", studentId: "pw-save-student-schedule", date: offsetDate(4), start: "11:00", end: "12:00", status: "Перенесено" },
      { id: "pw-schedule-done", studentId: "pw-save-student-schedule", date: effectiveDate, start: "11:00", end: "12:00", status: "Проведено" },
      { id: "pw-schedule-burned", studentId: "pw-save-student-schedule", date: offsetDate(3), start: "11:00", end: "12:00", status: "Сгорело" },
      { id: "pw-schedule-package-lesson", studentId: "pw-save-student-schedule", packageId: "pw-schedule-package", date: effectiveDate, start: "11:00", end: "12:00", status: "Не отмечено" }
    ],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);

  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(displayDate(effectiveDate));
    else await dialog.accept();
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-save-student-schedule"]').click();

  await expect(page.locator("#saveStudentSchedule")).toBeVisible();
  const rows = page.locator("#studentScheduleEditor .student-schedule-row");
  await rows.nth(0).locator("[data-schedule-day-trigger]").click();
  await rows.nth(0).locator('[data-schedule-day-choice="0"][data-day="Вт"]').click();
  await rows.nth(1).locator("[data-schedule-day-trigger]").click();
  await rows.nth(1).locator('[data-schedule-day-choice="1"][data-day="Пт"]').click();
  await rows.nth(0).locator("[data-schedule-start]").fill("15:00");
  await rows.nth(0).locator("[data-schedule-end]").fill("16:00");
  await rows.nth(1).locator("[data-schedule-start]").fill("15:00");
  await rows.nth(1).locator("[data-schedule-end]").fill("16:00");
  await page.locator("#saveStudentSchedule").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-save-student-schedule");
  expect(student.schedule).toEqual(newSchedule);
  expect(student.days).toEqual(["Вт", "Пт"]);
  expect(student.frequency).toBe(2);
  expect(student.scheduleVersions).toEqual([
    { from: offsetDate(-30), schedule: oldSchedule },
    { from: effectiveDate, schedule: newSchedule }
  ]);
  const lessons = saved.lessons.filter(item => item.studentId === student.id);
  expect(lessons.some(item => item.id === "pw-schedule-before")).toBe(true);
  expect(lessons.some(item => item.id === "pw-schedule-planned")).toBe(false);
  expect(lessons.some(item => item.id === "pw-schedule-transferred")).toBe(false);
  expect(lessons.find(item => item.id === "pw-schedule-done")?.status).toBe("Проведено");
  expect(lessons.find(item => item.id === "pw-schedule-burned")?.status).toBe("Сгорело");
  expect(lessons.find(item => item.id === "pw-schedule-package-lesson")?.packageId).toBe("pw-schedule-package");
});

test("новый абонемент предупреждает о смене расписания и сохраняет новую версию с даты первого занятия", async ({ page }) => {
  const today = new Date();
  const daysUntilTuesday = (2 - today.getDay() + 7) % 7 || 7;
  const firstDate = offsetDate(daysUntilTuesday);
  const secondDate = offsetDate(daysUntilTuesday + 3);
  const dayLabels = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const firstDay = dayLabels[parseDateValue(firstDate).getDay()];
  const secondDay = dayLabels[parseDateValue(secondDate).getDay()];
  const oldSchedule = [
    { day: "Пн", start: "10:00", end: "11:00" },
    { day: "Чт", start: "10:00", end: "11:00" }
  ];
  const newSchedule = [
    { day: firstDay, start: "12:00", end: "13:00" },
    { day: secondDay, start: "12:00", end: "13:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-schedule-version",
      name: "Проверка версии расписания",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule: oldSchedule,
      scheduleStartDate: offsetDate(-30),
      historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: oldSchedule }],
      packages: [{ id: "pw-package-schedule-version-old", size: 8, status: "Завершён", firstLessonDate: offsetDate(-30), endDate: offsetDate(-1), schedule: oldSchedule }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);

  let warning = "";
  page.on("dialog", async dialog => {
    if (dialog.type() === "confirm") warning = dialog.message();
    await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-schedule-version"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("60");
  const dayRows = page.locator("#packageScheduleEditor .package-schedule-row");
  await dayRows.nth(0).locator("[data-package-day]").click();
  await dayRows.nth(0).locator('[data-package-day-choice="' + firstDay + '"]').click();
  await dayRows.nth(1).locator("[data-package-day]").click();
  await dayRows.nth(1).locator('[data-package-day-choice="' + secondDay + '"]').click();
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("12:00");
  await expect(page.locator("#packageScheduleEditor [data-package-end]").nth(0)).toHaveValue("13:00");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(1).fill("12:00");
  await expect(page.locator("#packageScheduleEditor [data-package-end]").nth(1)).toHaveValue("13:00");
  await page.locator("#calculatePackageDates").click();
  expect(warning).toContain("расписание в карточке ученика отличается");
  expect(warning).toContain(firstDay);
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#saveNewPackage").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-schedule-version");
  expect(student.scheduleVersions).toEqual([
    { from: offsetDate(-30), schedule: oldSchedule },
    { from: firstDate, schedule: newSchedule }
  ]);
  expect(student.schedule).toEqual(newSchedule);
  expect(student.scheduleStartDate).toBe(firstDate);
  const createdPackage = student.packages.at(-1);
  expect(saved.lessons.filter(item => item.studentId === student.id && item.packageId === createdPackage.id)).toHaveLength(8);
  expect(saved.lessons.filter(item => item.packageId === createdPackage.id).every(item => compareDateValues(item.date, firstDate) >= 0)).toBe(true);
});


test("карточка ученика содержит основные действия и открывает историю", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();
  await expect(page.locator("#student-card .profile-right-top .add-package-button")).toBeVisible();
  await expect(page.locator("#student-card .profile-right-top .student-back-button")).toBeVisible();
  await expect(page.locator("#studentStatusTrigger")).toBeVisible();
  await expect(page.locator("#showPackageHistory")).toBeVisible();
  await expect(page.locator('#student-card [data-mini-month][data-mini-calendar="student"]')).toHaveCount(2);

  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryModal")).toHaveClass(/open/);
  await page.locator("#closePackageHistory").click();
  await expect(page.locator("#packageHistoryModal")).not.toHaveClass(/open/);
});

test("селекты карточки ученика компактные, выбранные дни отображаются чипами и удаляются", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  await expect(page.locator("#studentStatusTrigger")).toBeVisible();
  await expect(page.locator("#profilePackageTrigger")).toBeVisible();
  await expect(page.locator("#studentDaysLabel .selected-day-chip")).toHaveCount(2);

  const dimensions = await page.locator("#studentStatusTrigger").evaluate(element => {
    const style = getComputedStyle(element);
    return { height: element.getBoundingClientRect().height, radius: style.borderRadius };
  });
  expect(dimensions.height).toBeLessThanOrEqual(34);
  expect(dimensions.radius).toBe("8px");
  await expect(page.locator('#studentDaysLabel [data-remove-day="Пн"]')).toHaveCount(0);

  await page.locator("#studentDaysTrigger").click();
  await page.locator('#studentDaysMenu [data-day-choice="Пн"]').click();
  await expect(page.locator('#studentDaysLabel [data-selected-day="Пн"]')).toHaveCount(0);
  await expect(page.locator('#studentDaysMenu [data-day-choice="Пн"]')).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#profileFrequency")).toHaveText("1");
});


test("изменение дней не сохраняется при сохранении заметок до подтверждения расписания", async ({ page }) => {
  const fixture = valeriaFixture();
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="valeria"]').click();

  await page.locator("#studentDaysTrigger").click();
  await page.locator('#studentDaysMenu [data-day-choice="Пн"]').click();
  await expect(page.locator("#profileFrequency")).toHaveText("1");

  const scheduleRow = page.locator("#studentScheduleEditor .student-schedule-row").first();
  await scheduleRow.locator("[data-schedule-day-trigger]").click();
  await scheduleRow.locator('[data-schedule-day-choice="0"][data-day="Вт"]').click();
  await expect(page.locator("#profileFrequency")).toHaveText("1");

  await page.locator("#studentGoals").fill("Черновое изменение заметки");
  await page.locator("#studentGoals").blur();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "valeria");
  expect(student.days).toEqual(["Пн", "Чт"]);
  expect(student.frequency).toBe(2);
  expect(student.schedule).toEqual(fixture.students[0].schedule);
  expect(student.goals).toBe("Черновое изменение заметки");
});

test("карточка ученика содержит подписи и основные элементы управления", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-page="students"]').click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  const structure = await page.locator("#student-card .profile-summary").evaluate(root => ({
    labels: root.querySelectorAll(".compact-field > span, .profile-meta > span").length,
    controls: [
      root.querySelector("#studentStatusTrigger"),
      root.querySelector("#studentDaysTrigger"),
      root.querySelector("#profilePackageTrigger")
    ].map(Boolean),
    scheduleEditor: Boolean(root.querySelector("#studentScheduleEditor"))
  }));
  expect(structure.labels).toBe(5);
  expect(structure.controls).toEqual([true, true, true]);
  expect(structure.scheduleEditor).toBe(true);
});

test("палитра вариантов ограничена девятью цветами и выбор сохраняется после перезагрузки", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-page="students"]').click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  await page.locator("#studentStatusTrigger").click();
  await expect(page.locator("#studentStatusMenu")).toBeVisible();
  await expect(page.locator("#studentStatusMenu [data-option-color-choice]")).toHaveCount(27);
  await expect(page.locator("#studentStatusMenu input[type='color']")).toHaveCount(0);
  await page.locator('[data-open-color-palette][aria-label="Изменить цвет варианта Активный"]').click();
  await page.locator('[data-option-color-choice][data-color-group="status"][data-color-name="Активный"][data-color-value="#D4E2F8"]').click();

  await page.locator("#studentDaysTrigger").click();
  await expect(page.locator("#studentDaysMenu")).toBeVisible();
  await expect(page.locator("#studentDaysMenu [data-option-color-choice]")).toHaveCount(63);
  await page.locator('#studentDaysMenu [data-open-color-palette][aria-label="Изменить цвет дня Пн"]').click();
  await page.locator('#studentDaysMenu [data-option-color-choice][data-color-group="weekdays"][data-color-name="Пн"][data-color-value="#ECEDEE"]').click();

  await page.locator("#profilePackageTrigger").click();
  await expect(page.locator("#profilePackageMenu")).toBeVisible();
  await expect(page.locator("#profilePackageMenu [data-option-color-choice]")).toHaveCount(18);
  await page.locator('#profilePackageMenu [data-open-color-palette][aria-label="Изменить цвет варианта 8 занятий"]').click();
  await page.locator('#profilePackageMenu [data-option-color-choice][data-color-group="packages"][data-color-name="8"][data-color-value="#F8DEC6"]').click();

  await page.reload();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.optionColors.status["Активный"]).toBe("#D4E2F8");
  expect(saved.optionColors.weekdays["Пн"]).toBe("#ECEDEE");
  expect(saved.optionColors.packages["8"]).toBe("#F8DEC6");
  await expect(page.locator("#studentStatusTrigger")).toHaveText("Активный");
});

test("карточка абонемента показывает 12 занятий: два ряда кружков и две колонки дат", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Ср", start: "11:00", end: "12:00" },
    { day: "Пт", start: "11:00", end: "12:00" }
  ];
  const dates = [];
  const cursor = parseDateValue(firstDate);
  while (dates.length < 12) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    const slot = schedule.find(item => item.day === day);
    if (slot) dates.push({ date: localDate(cursor), start: slot.start, end: slot.end });
    cursor.setDate(cursor.getDate() + 1);
  }
  const end = parseDateValue(firstDate);
  end.setDate(end.getDate() + 39);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-12-visual",
      name: "Проверка 12 занятий",
      status: "Активный",
      days: ["Пн", "Ср", "Пт"],
      frequency: 3,
      packageSize: 12,
      schedule,
      scheduleStartDate: offsetDate(-60),
      scheduleVersions: [{ from: offsetDate(-60), schedule }],
      packages: [{
        id: "pw-package-12",
        number: 1,
        size: 12,
        price: 12000,
        status: "Активный",
        firstLessonDate: firstDate,
        baseEndDate: localDate(end),
        endDate: localDate(end),
        schedule
      }]
    }],
    lessons: dates.map((item, index) => ({
      id: "pw-package-12-lesson-" + (index + 1),
      studentId: "pw-package-12-visual",
      packageId: "pw-package-12",
      date: item.date,
      start: item.start,
      end: item.end,
      originalDate: item.date,
      originalStart: item.start,
      originalEnd: item.end,
      status: "Не отмечено"
    })),
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-12-visual"]').click();
  await expect(page.locator("#activePackageCard .package-lesson-dot")).toHaveCount(12);
  await expect(page.locator("#activePackageCard .package-contents")).toHaveClass(/package-size-12/);
  const dateList = page.locator("#activePackageCard .package-date-list");
  await expect(dateList).toHaveCSS("max-height", "none");
  await expect(dateList).toHaveCSS("overflow-y", "visible");
  const dotGrid = page.locator("#activePackageCard .package-lesson-grid");
  expect(await dotGrid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(6);
  const dateGrid = dateList.locator(".package-lesson-list");
  await expect(dateGrid).toHaveCSS("grid-auto-flow", "column");
  expect(await dateGrid.evaluate(element => getComputedStyle(element).gridTemplateRows.split(" ").length)).toBe(6);
  await expect(dateGrid).toHaveCSS("grid-template-columns", /.+ .+/);
  await expect(dateList.locator(".package-lesson-row")).toHaveCount(12);
  await expect(dateList.locator('[data-package-index="1"] .package-lesson-number')).toHaveText("1.");
  await expect(dateList.locator('[data-package-index="12"] .package-lesson-number')).toHaveText("12.");
  const columns = await dateGrid.evaluate(element => {
    const rect = index => element.querySelector('[data-package-index="' + index + '"]').getBoundingClientRect();
    return { first: rect(1).x, sixth: rect(6).x, seventh: rect(7).x, twelfth: rect(12).x };
  });
  expect(Math.abs(columns.first - columns.sixth)).toBeLessThan(2);
  expect(columns.seventh).toBeGreaterThan(columns.first);
  expect(Math.abs(columns.seventh - columns.twelfth)).toBeLessThan(2);
});

test("перенос занятия в карточке абонемента сдвигает последующие занятия по расписанию и не меняет срок", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = [];
  const cursor = parseDateValue(firstDate);
  while (dates.length < 8) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    const slot = schedule.find(item => item.day === day);
    if (slot) dates.push({ date: localDate(cursor), start: slot.start, end: slot.end });
    cursor.setDate(cursor.getDate() + 1);
  }
  const end = parseDateValue(firstDate);
  end.setDate(end.getDate() + 39);
  const endDate = localDate(end);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-package-cascade",
      name: "Проверка переноса",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: offsetDate(-60),
      scheduleVersions: [{ from: offsetDate(-60), schedule }],
      packages: [{
        id: "pw-package-cascade-id",
        number: 1,
        size: 8,
        price: 8000,
        status: "Активный",
        firstLessonDate: firstDate,
        baseEndDate: endDate,
        endDate,
        schedule
      }]
    }],
    lessons: dates.map((item, index) => ({
      id: "pw-package-cascade-lesson-" + (index + 1),
      studentId: "pw-package-cascade",
      packageId: "pw-package-cascade-id",
      date: item.date,
      start: item.start,
      end: item.end,
      originalDate: item.date,
      originalStart: item.start,
      originalEnd: item.end,
      status: "Не отмечено"
    })),
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-cascade"]').click();
  const packageCard = page.locator("#activePackageCard");
  await expect(packageCard.locator(".package-lesson-dot")).toHaveCount(8);
  await expect(packageCard.locator(".package-lesson-row")).toHaveCount(8);
  const dotGrid = packageCard.locator(".package-lesson-grid");
  expect(await dotGrid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(8);
  const dateGrid = packageCard.locator(".package-lesson-list");
  await expect(dateGrid).toHaveCSS("grid-auto-flow", "column");
  expect(await dateGrid.evaluate(element => getComputedStyle(element).gridTemplateRows.split(" ").length)).toBe(4);
  await expect(dateGrid).toHaveCSS("grid-template-columns", /.+ .+/);
  await expect(packageCard.locator('[data-package-index="8"] .package-lesson-number')).toHaveText("8.");
  const columnPositions = await dateGrid.evaluate(element => ({
    first: element.querySelector('[data-package-index="1"]').getBoundingClientRect().x,
    fourth: element.querySelector('[data-package-index="4"]').getBoundingClientRect().x,
    fifth: element.querySelector('[data-package-index="5"]').getBoundingClientRect().x,
    eighth: element.querySelector('[data-package-index="8"]').getBoundingClientRect().x
  }));  expect(Math.abs(columnPositions.first - columnPositions.fourth)).toBeLessThan(2);
  expect(columnPositions.fifth).toBeGreaterThan(columnPositions.first);
  expect(Math.abs(columnPositions.fifth - columnPositions.eighth)).toBeLessThan(2);
  await confirmPackageTransfer(page, "pw-package-cascade-lesson-1", dates[1].date);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moved = saved.lessons.filter(item => item.packageId === "pw-package-cascade-id").sort((a, b) => compareDateValues(a.originalDate, b.originalDate));
  const expectedDates = [...dates.slice(1).map(item => item.date)];
  const last = parseDateValue(dates[7].date);
  last.setDate(last.getDate() + 1);
  while (!schedule.some(item => item.day === ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][last.getDay()])) last.setDate(last.getDate() + 1);
  expectedDates.push(localDate(last));
  expect(moved.map(item => item.date)).toEqual(expectedDates);
  expect(new Set(moved.map(item => item.date)).size).toBe(moved.length);
  expect(moved.map(item => item.status)).toEqual([
    "Перенесено",
    ...Array(moved.length - 1).fill("Не отмечено")
  ]);
  expect(moved[0].originalDate).toBe(dates[0].date);
  expect(moved[0].transferEventId).toBeTruthy();
  expect(moved.slice(1).every(item => !item.transferEventId)).toBe(true);
  const pkg = saved.students.find(item => item.id === "pw-package-cascade").packages[0];
  expect(pkg.endDate).toBe(endDate);
  expect(pkg.transferEvents).toHaveLength(1);
  expect(pkg.transferEvents[0].lessonId).toBe(moved[0].id);
  expect(pkg.transferEvents[0].affectedLessonIds).toEqual(moved.map(item => item.id));
});


test("форма добавления абонемента открывается при пустой карточке действующего абонемента", async ({ page }) => {
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), valeriaFixture());
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="valeria"]').click();

  await expect(page.locator("#activePackageCard")).toBeEmpty();
  await page.locator("#togglePackageBuilder").click();
  await expect(page.locator("#student-card .profile-right-column > .package-builder-wrap")).toBeVisible();
  await expect(page.locator("#packageBuilder")).toHaveClass(/open/);
});

test("при действующем абонементе следующий создаётся ожидающим активации без даты и расписания", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(2);
  await expect(page.locator("#scheduleStartDate")).toHaveCount(0);
  await expect(page.locator("#historyStartDate")).toHaveCount(0);
  await expect(page.locator("#saveStudentSchedule")).toBeVisible();
  await expect(page.locator("#generateStudentHistory")).toHaveCount(0);

  await page.locator("#togglePackageBuilder").click();
  await expect(page.locator("#packageBuilder")).toHaveClass(/open/);
  await expect(page.locator("#packageFirstDateField")).toBeHidden();
  await expect(page.locator("#packageDurationField")).toBeHidden();
  await expect(page.locator("#packageScheduleEditor")).toBeHidden();
  await expect(page.locator("#calculatePackageDates")).toBeHidden();
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await expect(page.locator("#saveNewPackage")).toHaveText("Сохранить ожидающий абонемент");
});


test("при первом открытии старые данные абонемента Валерии очищаются, расписание сохраняется", async ({ page }) => {
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "valeria", name: "Валерия", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 12, packagePrice: 12000,
      schedule, scheduleStartDate: "", historyStartDate: "",
      scheduleVersions: [],
      goals: "Сохранить заметку",
      packages: [{
        id: "valeria-old-package", number: 1, size: 12, price: 12000,
        status: "Активный", firstLessonDate: "01.10.2026",
        baseEndDate: "09.11.2026", endDate: "09.11.2026", schedule
      }]
    }],
    lessons: [{
      id: "valeria-old-lesson", studentId: "valeria", packageId: "valeria-old-package",
      date: "05.10.2026", start: "11:00", end: "12:00",
      originalDate: "05.10.2026", originalStart: "11:00", originalEnd: "12:00",
      status: "Проведено"
    }],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12], appSettings: { historyPackageMode: "dates", valeriaPackageResetV1: true }
  };
  await page.addInitScript(data => { if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)); }, fixture);
  await page.goto("/");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const valeria = saved.students.find(item => item.id === "valeria");
  expect(valeria.packages).toEqual([]);
  expect(valeria.packageSize).toBe(8);
  expect(valeria.packagePrice).toBeUndefined();
  expect(valeria.schedule).toEqual(schedule);
  expect(valeria.days).toEqual(["Пн", "Чт"]);
  expect(valeria.frequency).toBe(2);
  expect(valeria.scheduleVersions).toEqual([]);
  expect(valeria.goals).toBe("Сохранить заметку");
  expect(saved.lessons.some(item => item.id === "valeria-old-lesson")).toBe(false);
  expect(saved.lessons.filter(item => item.studentId === "valeria" && item.packageId)).toEqual([]);
  expect(saved.appSettings.valeriaPackageResetV1).toBe(true);
  expect(saved.appSettings.valeriaPackagesClearedV2).toBe(true);

  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="valeria"]').click();
  await expect(page.locator("#activePackageCard")).toBeEmpty();
});


test("новый ученик создаётся без абонемента и без истории абонементов", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.getByRole("button", { name: /Добавить ученика/ }).click();
  await page.locator("#newStudentName").fill("Новый ученик без абонемента");
  await page.getByRole("button", { name: "Создать ученика" }).click();

  const studentCard = page.locator('[data-student-id]').filter({ hasText: "Новый ученик без абонемента" });
  await expect(studentCard).toBeVisible();
  await studentCard.click();
  await expect(page.locator("#activePackageCard")).toBeEmpty();

  await page.locator("#togglePackageBuilder").click();
  await expect(page.locator("#packageBuilder")).toHaveClass(/open/);
  await expect(page.locator("#newPackageSize")).toHaveValue("");
  await expect(page.locator("#newPackageSizeTrigger")).toHaveText("");
  await expect(page.locator("#newPackageSizeMenu [data-builder-select-choice]")).toHaveCount(2);

  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryList")).toBeEmpty();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const created = saved.students.find(item => item.name === "Новый ученик без абонемента");
  expect(created.packages).toEqual([]);
});

test("расчёт нового абонемента блокируется, если в карточке ученика не указана продолжительность урока", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-no-lesson-duration";
  fixture.students[0].name = "Ученик без длительности";
  fixture.students[0].lessonDuration = null;
  fixture.students[0].packageSize = null;
  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-no-lesson-duration"]').click();
  await page.locator("#togglePackageBuilder").click();

  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#newPackageSizeTrigger").click();
  await page.locator('#newPackageSizeMenu [data-value="8"]').click();
  for (const row of await page.locator("#packageScheduleEditor .package-schedule-row").all()) {
    await row.locator("[data-package-start]").fill("11:00");
  }

  let message = "";
  page.once("dialog", async dialog => {
    message = dialog.message();
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Рассчитать абонемент" }).click();

  expect(message).toContain("Сначала укажите продолжительность урока в карточке ученика");
  await expect(page.locator("#packagePreview")).toBeEmpty();
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-no-lesson-duration").packages).toEqual([]);
});

test("срок абонемента рассчитывается по введённой длительности, включая первый день", async ({ page }) => {
  const firstDate = nextMonday();
  const expectedEnd = parseDateValue(firstDate);
  expectedEnd.setDate(expectedEnd.getDate() + 39);
  const expectedEndDate = localDate(expectedEnd);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-duration",
      name: "Проверка срока",
      status: "Активный",
      lessonDuration: 60,
      days: ["Пн", "Вт"],
      frequency: 2,
      packageSize: 8,
      schedule: [
        { day: "Пн", start: "11:00", end: "12:00" },
        { day: "Вт", start: "11:00", end: "12:00" }
      ],
      scheduleStartDate: offsetDate(100),
      historyStartDate: offsetDate(100),
      scheduleVersions: [{
        from: offsetDate(100),
        schedule: [
          { day: "Пн", start: "11:00", end: "12:00" },
          { day: "Вт", start: "11:00", end: "12:00" }
        ]
      }],
      packages: []
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-duration"]').click();
  await page.locator("#togglePackageBuilder").click();

  await expect(page.locator("#newPackageSizeTrigger")).toBeVisible();
  await expect(page.locator("#newPackageFrequencyTrigger")).toBeVisible();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("40");

  for (const row of await page.locator("#packageScheduleEditor .package-schedule-row").all()) {
    await row.locator("[data-package-start]").fill("11:00");
    await expect(row.locator("[data-package-end]")).toHaveValue("12:00");
  }

  await page.getByRole("button", { name: "Рассчитать абонемент" }).click();
  await expect(page.locator("#packagePreview")).toContainText("Последний день действия");
  await expect(page.locator("#packagePreview")).toContainText(expectedEndDate);

  await page.locator("#newPackagePrice").fill("16000");
  await expect(page.locator("#newPackagePrice")).toHaveValue("16000");
  await expect(page.getByRole("button", { name: "Сохранить абонемент" })).toBeDisabled();

  const changedPaymentDate = new Date();
  changedPaymentDate.setDate(changedPaymentDate.getDate() + 1);
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(changedPaymentDate)));
  await expect(page.getByRole("button", { name: "Сохранить абонемент" })).toBeDisabled();

  await page.getByRole("button", { name: "Рассчитать абонемент" }).click();
  await expect(page.locator("#packagePreview")).toContainText(expectedEndDate);
  await page.getByRole("button", { name: "Сохранить абонемент" }).click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-duration");
  expect(student.packages).toHaveLength(1);
  expect(student.packages[0]).toMatchObject({
    number: 1,
    size: 8,
    price: 16000,
    paymentDate: displayDate(localDate(changedPaymentDate)),
    firstLessonDate: firstDate,
    baseEndDate: expectedEndDate,
    endDate: expectedEndDate,
    lessonDuration: 60
  });
  const lessons = saved.lessons.filter(item => item.packageId === student.packages[0].id);
  expect(lessons).toHaveLength(8);
  expect(lessons.every(item => compareDateValues(item.date, firstDate) >= 0 && compareDateValues(item.date, expectedEndDate) <= 0)).toBe(true);

  const activeCard = page.locator("#activePackageCard");
  await expect(activeCard).toContainText("Действующий абонемент № 1");
  await expect(activeCard).toContainText(displayDate(firstDate));
  await expect(activeCard).toContainText(displayDate(expectedEndDate));
  await expect(activeCard).toContainText("16 000 руб.");
  await expect(activeCard.locator(".package-lesson-dot")).toHaveCount(8);
  await expect(activeCard.locator(".package-lesson-row")).toHaveCount(8);
  await expect(activeCard).toContainText("8Осталось");

  await page.locator('[data-page="home"]').click();
  await page.locator('#homeMiniCalendar [data-select-schedule-date="'+firstDate+'"]').click();
  await expect(page.locator("#boardView")).toContainText("Проверка срока");
  await expect(page.locator("#boardView")).toContainText("11:00–12:00");
  await expect(page.locator("#boardView .lesson-card")).toHaveCount(2);

  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator("#calendarView")).toHaveClass(/active/);
  await expect(page.locator("#calendarView")).toContainText("Проверка срока");
  await expect(page.locator("#calendarView .calendar-event")).toHaveCount(2);
});


test("абонемент на 12 занятий допускает два обычных переноса и требует подтверждения третьего", async ({ page }) => {
  const dayDate = offsetDate(-1);
  const firstTargetDate = offsetDate(6);
  const secondTargetDate = offsetDate(20);
  const thirdTargetDate = offsetDate(34);
  const firstPackageDate = offsetDate(-30);
  const endDate = offsetDate(39);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(dayDate).getDay()];
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const packageId = "pw-quota-12-package";
  const studentId = "pw-quota-12";
  const lessons = [dayDate, firstTargetDate, secondTargetDate].map((date, index) => ({
    id: "pw-quota-12-lesson-" + (index + 1), studentId, packageId,
    date, start: "11:00", end: "12:00", originalDate: date,
    originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено"
  }));
  const fixture = {
    version: 1,
    students: [{
      id: studentId, name: "Проверка лимита 12 занятий", status: "Активный",
      days: [day], frequency: 1, packageSize: 12, schedule,
      scheduleStartDate: firstPackageDate,
      scheduleVersions: [{ from: firstPackageDate, schedule }],
      packages: [{
        id: packageId, number: 1, size: 12, status: "Активный",
        firstLessonDate: firstPackageDate, baseEndDate: endDate, endDate, schedule, transferEvents: []
      }]
    }],
    lessons, vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="' + studentId + '"]').click();

  await confirmPackageTransfer(page, lessons[0].id, firstTargetDate);
  await confirmPackageTransfer(page, lessons[1].id, secondTargetDate);
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students[0].packages[0];
  expect(pkg.transferEvents).toHaveLength(2);

  let warning;
  page.once("dialog", async dialog => {
    warning = { type: dialog.type(), message: dialog.message() };
    await dialog.dismiss();
  });
  await confirmPackageTransfer(page, lessons[2].id, thirdTargetDate);
  expect(warning?.type).toBe("confirm");
  expect(warning?.message.toLowerCase()).toContain("лимит переносов");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.transferEvents).toHaveLength(2);

  page.once("dialog", async dialog => { expect(dialog.type()).toBe("confirm"); await dialog.accept(); });
  await confirmPackageTransfer(page, lessons[2].id, thirdTargetDate);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.transferEvents).toHaveLength(3);
  expect(saved.lessons.find(item => item.id === lessons[2].id)).toMatchObject({ date: thirdTargetDate, status: "Перенесено" });
  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(3);
  expect(saved.lessons.find(item => item.id === lessons[2].id).date).toBe(thirdTargetDate);
});

test("перенос одного урока не записывает переносы на остальные уроки абонемента", async ({ page }) => {
  const firstDate = offsetDate(-1);
  const secondDate = offsetDate(6);
  const firstTargetDate = offsetDate(13);
  const secondTargetDate = offsetDate(27);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][parseDateValue(firstDate).getDay()];
  const schedule = [{ day, start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-independent-transfers",
      name: "Независимые переносы",
      status: "Активный",
      days: [day],
      frequency: 1,
      packageSize: 12,
      schedule,
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule }],
      packages: [{
        id: "pw-independent-package",
        size: 12,
        status: "Активный",
        firstLessonDate: firstDate,
        baseEndDate: offsetDate(39),
        endDate: offsetDate(39),
        schedule
      }]
    }],
    lessons: [
      {
        id: "pw-independent-lesson-1",
        studentId: "pw-independent-transfers",
        packageId: "pw-independent-package",
        date: firstDate,
        start: "11:00",
        end: "12:00",
        originalDate: firstDate,
        originalStart: "11:00",
        originalEnd: "12:00",
        status: "Не отмечено"
      },
      {
        id: "pw-independent-lesson-2",
        studentId: "pw-independent-transfers",
        packageId: "pw-independent-package",
        date: secondDate,
        start: "11:00",
        end: "12:00",
        originalDate: secondDate,
        originalStart: "11:00",
        originalEnd: "12:00",
        status: "Не отмечено"
      }
    ],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-independent-transfers"]').click();

  await confirmPackageTransfer(page, "pw-independent-lesson-1", firstTargetDate);
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students.find(item => item.id === "pw-independent-transfers").packages[0];
  let lesson1 = saved.lessons.find(item => item.id === "pw-independent-lesson-1");
  let lesson2 = saved.lessons.find(item => item.id === "pw-independent-lesson-2");
  expect(pkg.transferEvents).toHaveLength(1);
  expect(pkg.transferEvents[0].lessonId).toBe("pw-independent-lesson-1");
  expect(lesson1.transferEventId).toBeTruthy();
  expect(lesson2.transferEventId).toBeFalsy();

  await confirmPackageTransfer(page, "pw-independent-lesson-2", secondTargetDate);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students.find(item => item.id === "pw-independent-transfers").packages[0];
  lesson1 = saved.lessons.find(item => item.id === "pw-independent-lesson-1");
  lesson2 = saved.lessons.find(item => item.id === "pw-independent-lesson-2");
  expect(pkg.transferEvents).toHaveLength(2);
  expect(pkg.transferEvents.map(item => item.lessonId).sort()).toEqual([
    "pw-independent-lesson-1",
    "pw-independent-lesson-2"
  ]);
  expect(lesson1.transferEventId).toBeTruthy();
  expect(lesson2.transferEventId).toBeTruthy();
  expect(lesson1.transferEventId).not.toBe(lesson2.transferEventId);
});


function scheduledDatesFrom(firstDate, schedule, count) {
  const dates = [];
  const cursor = parseDateValue(firstDate);
  while (dates.length < count) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    if (schedule.some(item => item.day === day)) dates.push(localDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function cascadeFixture({ studentId, packageId, firstDate, endDate, schedule, lessons, status = "Активный", pauseStartDate = "", pausePeriods = [], vacations = [] }) {
  return {
    version: 1,
    students: [{
      id: studentId,
      name: "Проверка последовательного переноса",
      status,
      days: status === "На паузе" ? [] : schedule.map(item => item.day),
      frequency: status === "На паузе" ? 0 : schedule.length,
      packageSize: 8,
      schedule: status === "На паузе" ? [] : schedule,
      scheduleStartDate: firstDate,
      scheduleVersions: [{ from: firstDate, schedule: status === "На паузе" ? [] : schedule }],
      pauseStartDate,
      pausePeriods,
      packages: [{
        id: packageId,
        number: 1,
        size: 8,
        status: "Активный",
        firstLessonDate: firstDate,
        baseEndDate: endDate,
        endDate,
        schedule
      }]
    }],
    lessons,
    vacations,
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
}

test("перенос на дату внутри действующей паузы не сохраняется", async ({ page }) => {
  const firstDate = nextMonday();
  const targetDate = nextDateForSchedule(firstDate, [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ]);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const packageId = "pw-active-pause-package";
  const lesson = {
    id: "pw-active-pause-lesson",
    studentId: "pw-active-pause",
    packageId,
    date: firstDate,
    start: "11:00",
    end: "12:00",
    originalDate: firstDate,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  };
  const fixture = cascadeFixture({
    studentId: "pw-active-pause",
    packageId,
    firstDate,
    endDate: offsetDate(45),
    schedule,
    lessons: [lesson],
    status: "На паузе",
    pauseStartDate: offsetDate(-2)
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-active-pause"]').click();

  let warning = "";
  page.once("dialog", async dialog => { warning = dialog.message(); await dialog.accept(); });
  await confirmPackageTransfer(page, lesson.id, targetDate);
  expect(warning).toContain("нет подходящей свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0]).toMatchObject({ date: firstDate, status: "Не отмечено" });
  expect(saved.students[0].packages[0].transferEvents || []).toHaveLength(0);
});

test("последующие занятия при переносе пропускают завершённый период паузы", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 7);
  const packageId = "pw-pause-cascade-package";
  const lessons = dates.slice(0, 4).map((date, index) => ({
    id: "pw-pause-cascade-" + (index + 1),
    studentId: "pw-pause-cascade",
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  }));
  const pauseFrom = dates[2];
  const pauseTo = dates[3];
  const fixture = cascadeFixture({
    studentId: "pw-pause-cascade",
    packageId,
    firstDate,
    endDate: offsetDate(60),
    schedule,
    lessons,
    pausePeriods: [{ from: pauseFrom, to: pauseTo }]
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-cascade"]').click();

  let pauseBoundaryWarning = "";
  page.once("dialog", async dialog => { pauseBoundaryWarning = dialog.message(); await dialog.accept(); });
  await confirmPackageTransfer(page, lessons[0].id, pauseTo);
  expect(pauseBoundaryWarning).toContain("нет подходящей свободной даты");
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons.find(item => item.id === lessons[0].id).date).toBe(firstDate);
  expect(saved.students[0].packages[0].transferEvents || []).toHaveLength(0);

  await confirmPackageTransfer(page, lessons[0].id, dates[1]);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moved = saved.lessons.filter(item => item.packageId === packageId).sort((a, b) => compareDateValues(a.originalDate, b.originalDate));
  const firstAfterPause = nextDateForSchedule(pauseTo, schedule);
  expect(moved.map(item => item.date)).toEqual([dates[1], firstAfterPause, nextDateForSchedule(firstAfterPause, schedule), nextDateForSchedule(nextDateForSchedule(firstAfterPause, schedule), schedule)]);
  expect(moved.every(item => !(compareDateValues(item.date, pauseFrom) >= 0 && compareDateValues(item.date, pauseTo) <= 0))).toBe(true);
});

test("последующие занятия при переносе пропускают отпуск преподавателя", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 7);
  const packageId = "pw-vacation-cascade-package";
  const lessons = dates.slice(0, 4).map((date, index) => ({
    id: "pw-vacation-cascade-" + (index + 1),
    studentId: "pw-vacation-cascade",
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  }));
  const vacationFrom = dates[2];
  const vacationTo = dates[3];
  const fixture = cascadeFixture({
    studentId: "pw-vacation-cascade",
    packageId,
    firstDate,
    endDate: offsetDate(60),
    schedule,
    lessons,
    vacations: [{ from: vacationFrom, to: vacationTo }]
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-vacation-cascade"]').click();
  await confirmPackageTransfer(page, lessons[0].id, dates[1]);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moved = saved.lessons.filter(item => item.packageId === packageId).sort((a, b) => compareDateValues(a.originalDate, b.originalDate));
  const firstAfterVacation = nextDateForSchedule(vacationTo, schedule);
  expect(moved.map(item => item.date)).toEqual([dates[1], firstAfterVacation, nextDateForSchedule(firstAfterVacation, schedule), nextDateForSchedule(nextDateForSchedule(firstAfterVacation, schedule), schedule)]);
  expect(moved.every(item => !(compareDateValues(item.date, vacationFrom) >= 0 && compareDateValues(item.date, vacationTo) <= 0))).toBe(true);
});

test("если до конца абонемента не хватает дат, весь перенос отменяется без частичного сохранения", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 4);
  const packageId = "pw-atomic-transfer-package";
  const lessons = dates.slice(0, 3).map((date, index) => ({
    id: "pw-atomic-transfer-" + (index + 1),
    studentId: "pw-atomic-transfer",
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  }));
  const fixture = cascadeFixture({
    studentId: "pw-atomic-transfer",
    packageId,
    firstDate,
    endDate: dates[2],
    schedule,
    lessons
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-atomic-transfer"]').click();

  let warning = "";
  page.once("dialog", async dialog => { warning = dialog.message(); await dialog.accept(); });
  await confirmPackageTransfer(page, lessons[0].id, dates[1]);
  expect(warning).toContain("нет подходящей свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toEqual(lessons);
  expect(saved.students[0].packages[0].transferEvents || []).toHaveLength(0);
  await page.reload();
  const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(reloaded.lessons).toEqual(lessons);
  expect(reloaded.students[0].packages[0].transferEvents || []).toHaveLength(0);
});

test("принудительный перенос сверх лимита сдвигает только незавершённые занятия и учитывается один раз", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 8);
  const packageId = "pw-forced-cascade-package";
  const studentId = "pw-forced-cascade";
  const lessons = dates.slice(0, 5).map((date, index) => ({
    id: "pw-forced-cascade-lesson-" + (index + 1),
    studentId,
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: ["Перенесено", "Не отмечено", "Проведено", "Сгорело", "Не отмечено"][index],
    ...(index === 0 ? { transferEventId: "pw-existing-transfer" } : {})
  }));
  const fixture = cascadeFixture({
    studentId,
    packageId,
    firstDate,
    endDate: offsetDate(60),
    schedule,
    lessons
  });
  fixture.students[0].packages[0].transferEvents = [{
    id: "pw-existing-transfer",
    lessonId: lessons[0].id,
    createdAt: firstDate,
    affectedLessonIds: [lessons[0].id]
  }];

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="' + studentId + '"]').click();

  const targetDate = dates[5];
  let quotaWarning;
  page.once("dialog", async dialog => {
    quotaWarning = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
  });
  await confirmPackageTransfer(page, lessons[1].id, targetDate);
  expect(quotaWarning?.type).toBe("confirm");
  expect(quotaWarning?.message.toLowerCase()).toContain("лимит переносов");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const byId = Object.fromEntries(saved.lessons.map(item => [item.id, item]));
  const nextAfterTarget = nextDateForSchedule(targetDate, schedule);
  expect(byId[lessons[0].id]).toMatchObject({ date: dates[0], status: "Перенесено" });
  expect(byId[lessons[1].id]).toMatchObject({
    date: targetDate,
    status: "Перенесено",
    originalDate: dates[1]
  });
  expect(byId[lessons[2].id]).toMatchObject({ date: dates[2], status: "Проведено" });
  expect(byId[lessons[3].id]).toMatchObject({ date: dates[3], status: "Сгорело" });
  expect(byId[lessons[4].id]).toMatchObject({
    date: nextAfterTarget,
    status: "Не отмечено",
    originalDate: dates[4]
  });

  const pkg = saved.students.find(item => item.id === studentId).packages[0];
  expect(pkg.transferEvents).toHaveLength(2);
  expect(pkg.transferEvents.filter(item => item.lessonId === lessons[1].id)).toHaveLength(1);
  expect(pkg.transferEvents[1].affectedLessonIds).toEqual([lessons[1].id, lessons[4].id]);

  await page.reload();
  const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const reloadedPackage = reloaded.students.find(item => item.id === studentId).packages[0];
  expect(reloadedPackage.transferEvents).toHaveLength(2);
  expect(reloaded.lessons.find(item => item.id === lessons[1].id).date).toBe(targetDate);
  expect(reloaded.lessons.find(item => item.id === lessons[4].id).date).toBe(nextAfterTarget);
});

test("повторный каскадный перенос сохраняет первоначальные даты всей цепочки", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 12);
  const packageId = "pw-repeat-cascade-package";
  const studentId = "pw-repeat-cascade";
  const statuses = ["Не отмечено", "Не отмечено", "Проведено", "Сгорело", "Не отмечено"];
  const lessons = dates.slice(0, 5).map((date, index) => ({
    id: "pw-repeat-cascade-lesson-" + (index + 1),
    studentId,
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: statuses[index]
  }));
  const fixture = cascadeFixture({
    studentId,
    packageId,
    firstDate,
    endDate: offsetDate(60),
    schedule,
    lessons
  });

  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
    }
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="' + studentId + '"]').click();

  // Первый перенос сдвигает следующие незавершённые занятия.
  const firstTargetDate = dates[5];
  await confirmPackageTransfer(page, lessons[0].id, firstTargetDate);

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let byId = Object.fromEntries(saved.lessons.map(item => [item.id, item]));
  const firstFollowingDate = nextDateForSchedule(firstTargetDate, schedule);
  const secondFollowingDate = nextDateForSchedule(firstFollowingDate, schedule);
  expect(byId[lessons[0].id]).toMatchObject({ date: firstTargetDate, originalDate: dates[0], status: "Перенесено" });
  expect(byId[lessons[1].id]).toMatchObject({ date: firstFollowingDate, originalDate: dates[1], status: "Не отмечено" });
  expect(byId[lessons[2].id]).toMatchObject({ date: dates[2], originalDate: dates[2], status: "Проведено" });
  expect(byId[lessons[3].id]).toMatchObject({ date: dates[3], originalDate: dates[3], status: "Сгорело" });
  expect(byId[lessons[4].id]).toMatchObject({ date: secondFollowingDate, originalDate: dates[4], status: "Не отмечено" });

  // Повторное изменение даты того же занятия не расходует новый лимит.
  const secondTargetDate = dates[9];
  await confirmPackageTransfer(page, lessons[0].id, secondTargetDate);

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  byId = Object.fromEntries(saved.lessons.map(item => [item.id, item]));
  const finalFollowingDate = nextDateForSchedule(secondTargetDate, schedule);
  const finalLastDate = nextDateForSchedule(finalFollowingDate, schedule);
  expect(byId[lessons[0].id]).toMatchObject({
    date: secondTargetDate,
    originalDate: dates[0],
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Перенесено"
  });
  expect(byId[lessons[1].id]).toMatchObject({
    date: finalFollowingDate,
    originalDate: dates[1],
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  });
  expect(byId[lessons[2].id]).toMatchObject({ date: dates[2], originalDate: dates[2], status: "Проведено" });
  expect(byId[lessons[3].id]).toMatchObject({ date: dates[3], originalDate: dates[3], status: "Сгорело" });
  expect(byId[lessons[4].id]).toMatchObject({
    date: finalLastDate,
    originalDate: dates[4],
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  });

  const pkg = saved.students.find(item => item.id === studentId).packages[0];
  expect(pkg.transferEvents).toHaveLength(1);
  expect(pkg.transferEvents.map(item => item.lessonId)).toEqual([lessons[0].id]);
  expect(pkg.transferEvents[0].affectedLessonIds).toEqual([lessons[0].id, lessons[1].id, lessons[4].id]);

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  byId = Object.fromEntries(saved.lessons.map(item => [item.id, item]));
  expect(byId[lessons[0].id]).toMatchObject({ date: secondTargetDate, originalDate: dates[0], status: "Перенесено" });
  expect(byId[lessons[1].id]).toMatchObject({ date: finalFollowingDate, originalDate: dates[1], status: "Не отмечено" });
  expect(byId[lessons[2].id]).toMatchObject({ date: dates[2], originalDate: dates[2], status: "Проведено" });
  expect(byId[lessons[3].id]).toMatchObject({ date: dates[3], originalDate: dates[3], status: "Сгорело" });
  expect(byId[lessons[4].id]).toMatchObject({ date: finalLastDate, originalDate: dates[4], status: "Не отмечено" });
  const reloadedPackage = saved.students.find(item => item.id === studentId).packages[0];
  expect(reloadedPackage.transferEvents).toHaveLength(1);
  expect(reloadedPackage.transferEvents[0].affectedLessonIds).toEqual([lessons[0].id, lessons[1].id, lessons[4].id]);
});

test("проведённые и сгоревшие занятия не сдвигаются вместе с незавершёнными", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 7);
  const packageId = "pw-fixed-status-cascade-package";
  const statuses = ["Не отмечено", "Проведено", "Сгорело", "Не отмечено"];
  const lessons = dates.slice(0, 4).map((date, index) => ({
    id: "pw-fixed-status-cascade-" + (index + 1),
    studentId: "pw-fixed-status-cascade",
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: statuses[index]
  }));
  const targetDate = dates[5];
  const fixture = cascadeFixture({
    studentId: "pw-fixed-status-cascade",
    packageId,
    firstDate,
    endDate: offsetDate(60),
    schedule,
    lessons
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-fixed-status-cascade"]').click();
  await confirmPackageTransfer(page, lessons[0].id, targetDate);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const byId = Object.fromEntries(saved.lessons.map(item => [item.id, item]));
  expect(byId[lessons[0].id]).toMatchObject({ date: targetDate, status: "Перенесено" });
  expect(byId[lessons[1].id]).toMatchObject({ date: dates[1], status: "Проведено" });
  expect(byId[lessons[2].id]).toMatchObject({ date: dates[2], status: "Сгорело" });
  expect(byId[lessons[3].id]).toMatchObject({ date: nextDateForSchedule(targetDate, schedule), status: "Не отмечено" });
});


test("перенос непосредственно на дату отпуска преподавателя не сохраняется", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const targetDate = nextDateForSchedule(firstDate, schedule);
  const packageId = "pw-direct-vacation-transfer-package";
  const lesson = {
    id: "pw-direct-vacation-transfer-lesson",
    studentId: "pw-direct-vacation-transfer",
    packageId,
    date: firstDate,
    start: "11:00",
    end: "12:00",
    originalDate: firstDate,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  };
  const fixture = cascadeFixture({
    studentId: "pw-direct-vacation-transfer",
    packageId,
    firstDate,
    endDate: offsetDate(45),
    schedule,
    lessons: [lesson],
    vacations: [{ from: targetDate, to: targetDate }]
  });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-direct-vacation-transfer"]').click();

  let warning = "";
  page.once("dialog", async dialog => { warning = dialog.message(); await dialog.accept(); });
  await confirmPackageTransfer(page, lesson.id, targetDate);
  expect(warning).toContain("нет подходящей свободной даты");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0]).toMatchObject({ date: firstDate, status: "Не отмечено" });
  expect(saved.students[0].packages[0].transferEvents || []).toHaveLength(0);
});

test("перенос не изменяет другое занятие другого абонемента того же ученика", async ({ page }) => {
  const firstDate = nextMonday();
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const dates = scheduledDatesFrom(firstDate, schedule, 6);
  const studentId = "pw-other-package-cascade";
  const packageId = "pw-other-package-cascade-main";
  const otherPackageId = "pw-other-package-cascade-other";
  const mainLessons = dates.slice(0, 3).map((date, index) => ({
    id: "pw-other-package-main-" + (index + 1),
    studentId,
    packageId,
    date,
    start: "11:00",
    end: "12:00",
    originalDate: date,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  }));
  const otherLesson = {
    id: "pw-other-package-fixed-lesson",
    studentId,
    packageId: otherPackageId,
    date: dates[2],
    start: "11:00",
    end: "12:00",
    originalDate: dates[2],
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Не отмечено"
  };
  const fixture = {
    version: 1,
    students: [{
      id: studentId,
      name: "Другой абонемент того же ученика",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule,
      scheduleStartDate: firstDate,
      scheduleVersions: [{ from: firstDate, schedule }],
      packages: [
        {
          id: packageId,
          number: 1,
          size: 8,
          status: "Активный",
          firstLessonDate: firstDate,
          baseEndDate: offsetDate(60),
          endDate: offsetDate(60),
          schedule
        },
        {
          id: otherPackageId,
          number: 2,
          size: 8,
          status: "Завершён",
          firstLessonDate: firstDate,
          baseEndDate: offsetDate(60),
          endDate: offsetDate(60),
          schedule
        }
      ]
    }],
    lessons: [...mainLessons, otherLesson],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="' + studentId + '"]').click();
  await confirmPackageTransfer(page, mainLessons[0].id, dates[1]);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const mainSaved = saved.lessons.filter(item => item.packageId === packageId).sort((a, b) => compareDateValues(a.originalDate, b.originalDate));
  const otherSaved = saved.lessons.find(item => item.id === otherLesson.id);
  expect(mainSaved.map(item => item.date)).toEqual([dates[1], dates[3], dates[4]]);
  expect(new Set(mainSaved.map(item => item.date)).size).toBe(mainSaved.length);
  expect(otherSaved).toMatchObject({ date: dates[2], status: "Не отмечено" });
});


function savedPackageValidationFixture(pkg) {
  return {
    version: 1,
    students: [{
      id: "validation-student",
      name: "Проверка структуры абонемента",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [pkg]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
}

const invalidSavedPackageCases = [
  {
    name: "повторяющиеся даты сгорания в сохранённом абонементе",
    package: {
      id: "duplicate-burned-dates",
      historical: true,
      status: "Исторический",
      size: 8,
      firstLessonDate: "05.01.2026",
      endDate: "13.02.2026",
      paymentDate: "01.01.2026",
      price: 8000,
      completedCount: 2,
      burnedDates: ["12.01.2026", "12.01.2026"],
      transferRecords: [],
      remainingLessons: [
        { id: "burn-remaining-1", status: "Осталось" },
        { id: "burn-remaining-2", status: "Осталось" },
        { id: "burn-remaining-3", status: "Осталось" },
        { id: "burn-remaining-4", status: "Осталось" }
      ]
    }
  },
  {
    name: "повторяющиеся первоначальные даты переноса в сохранённом абонементе",
    package: {
      id: "duplicate-transfer-dates",
      historical: true,
      status: "Исторический",
      size: 8,
      firstLessonDate: "05.01.2026",
      endDate: "13.02.2026",
      paymentDate: "01.01.2026",
      price: 8000,
      completedCount: 2,
      burnedDates: [],
      transferRecords: [
        { originalDate: "12.01.2026", actualDate: "14.01.2026" },
        { originalDate: "12.01.2026", actualDate: "19.01.2026" }
      ],
      remainingLessons: Array.from({ length: 6 }, (_, index) => ({ id: "transfer-remaining-" + index, status: "Осталось" }))
    }
  },
  {
    name: "periodOnly абонемент без даты начала",
    package: {
      id: "period-only-missing-start",
      historical: true,
      periodOnly: true,
      status: "Активный"
    }
  },
  {
    name: "несогласованное количество оставшихся занятий и счётчиков",
    package: {
      id: "inconsistent-remaining-count",
      historical: true,
      status: "Исторический",
      size: 8,
      firstLessonDate: "05.01.2026",
      endDate: "13.02.2026",
      paymentDate: "01.01.2026",
      price: 8000,
      completedCount: 2,
      burnedCount: 1,
      transferredCount: 0,
      burnedDates: [],
      transferRecords: [],
      remainingLessons: [
        { id: "remaining-1", status: "Осталось" },
        { id: "remaining-2", status: "Осталось" },
        { id: "remaining-3", status: "Осталось" },
        { id: "remaining-4", status: "Осталось" }
      ]
    }
  },
];

for (const item of invalidSavedPackageCases) {
  test("загрузка блокируется, если " + item.name, async ({ page }) => {    const invalid = JSON.stringify(savedPackageValidationFixture(item.package));
    await page.addInitScript(raw => localStorage.setItem("teacherCabinetDataV1", raw), invalid);
    let message = "";
    page.once("dialog", async dialog => {
      message = dialog.message();
      await dialog.dismiss();
    });

    await page.goto("/");
    expect(message).toContain("расписании или абонементе");
    const storage = await page.evaluate(() => ({
      current: localStorage.getItem("teacherCabinetDataV1"),
      backup: localStorage.getItem("teacherCabinetDataV1.backup")
    }));
    expect(storage.current).toBe(invalid);
    expect(storage.backup).toBe(invalid);
    await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toBeVisible();
  });
}

test("исторический абонемент учитывает занятия из счётчиков и remainingLessons ровно один раз", async ({ page }) => {
  const pkg = {
    id: "count-consistency-valid",
    historical: true,
    status: "Исторический",
    size: 8,
    firstLessonDate: "05.01.2026",
    endDate: "13.02.2026",
    paymentDate: "01.01.2026",
    price: 8000,
    completedCount: 2,
    burnedCount: 1,
    transferredCount: 0,
    burnedDates: [],
    transferRecords: [{ originalDate: "12.01.2026", actualDate: "14.01.2026" }],
    remainingLessons: [
      { id: "count-done-1", status: "Проведено" },
      { id: "count-done-2", status: "Проведено" },
      { id: "count-burned-1", status: "Сгорело" },
      { id: "count-left-1", status: "Осталось" },
      { id: "count-left-2", status: "Осталось" }
    ]
  };
  const fixture = savedPackageValidationFixture(pkg);
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="validation-student"]').click();
  await page.locator("#showPackageHistory").click();

  const history = page.locator("#packageHistoryList");
  await expect(history).toContainText("Проведено: 4");
  await expect(history).toContainText("Сгорело: 2");
  await expect(history).toContainText("Осталось: 2");
  await expect(history).toContainText("Переносов: 1");

  await history.locator("summary").click();
  await history.locator('[data-hist-remaining-status]').filter({ has: page.locator('option[value="Осталось"]:checked') }).first().selectOption("Проведено");
  await expect(history).toContainText("Проведено: 5");
  await expect(history).toContainText("Сгорело: 2");
  await expect(history).toContainText("Осталось: 1");
  await expect(history).toContainText("Переносов: 1");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].size).toBe(8);
  expect(saved.students[0].packages[0].remainingLessons).toHaveLength(5);
});

test("исторические переносы не дублируются, старый счётчик сохраняется, а новые переносы добавляются", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-historical-transfer-accounting",
      name: "Проверка учёта исторических переносов",
      status: "Активный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [{ day: "Пн", start: "11:00", end: "12:00" }],
      packages: [{
        id: "pw-historical-transfer-accounting-package",
        historical: true,
        status: "Исторический",
        firstLessonDate: "01.01.2025",
        endDate: "10.02.2025",
        size: 8,
        price: 8000,
        completedCount: 4,
        burnedCount: 0,
        transferredCount: 3,
        burnedDates: [],
        transferRecords: [
          { originalDate: "08.01.2025", actualDate: "15.01.2025" }
        ],
        remainingLessons: [
          { id: "pw-historical-transfer-duplicate", status: "Проведено", date: "15.01.2025", start: "11:00", end: "12:00", transferCounted: true },
          { id: "pw-historical-transfer-left-1", status: "Осталось" },
          { id: "pw-historical-transfer-left-2", status: "Осталось" },
          { id: "pw-historical-transfer-left-3", status: "Осталось" }
        ]
      }]
    }],
    lessons: [],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => { if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)); }, fixture);
  let promptCount = 0;
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") {
      promptCount += 1;
      await dialog.accept(promptCount === 1 ? "20.01.2025" : "22.01.2025");
    } else {
      await dialog.accept();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical-transfer-accounting"]').click();
  await page.locator("#showPackageHistory").click();

  const history = page.locator("#packageHistoryList");
  await expect(history).toContainText("Переносов: 3");

  await history.locator("summary").click();
  await history.locator('[data-hist-remaining-status]').first().selectOption("Сгорело");
  await expect(history).toContainText("Переносов: 3");

  // Изменение статуса перерисовывает историю и закрывает раскрытый блок.
  await history.locator("summary").click();
  await history.locator('[data-hist-add-transfer="pw-historical-transfer-accounting-package"]').click();
  expect(promptCount).toBe(2);
  await expect(history).toContainText("Переносов: 4");

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students[0].packages[0];
  expect(pkg.transferredCount).toBe(3);
  expect(pkg.transferRecords).toHaveLength(2);
  expect(pkg.transferRecords[1]).toMatchObject({
    originalDate: "20.01.2025",
    actualDate: "22.01.2025",
    additional: true
  });
  expect(pkg.remainingLessons[0].transferCounted).toBe(true);

  await page.reload();
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-historical-transfer-accounting"]').click();
  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryList")).toContainText("Переносов: 4");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.transferredCount).toBe(3);
  expect(pkg.transferRecords).toHaveLength(2);
});

test("исторический periodOnly абонемент сохраняет фактическую дату окончания и сразу получает статус Завершён", async ({ page }) => {
  const fixture = savedPackageValidationFixture({
    id: "period-only-create-seed",
    historical: true,
    periodOnly: true,
    status: "Завершён",
    firstLessonDate: "01.01.2025",
    endDate: "02.01.2025"
  });
  fixture.students[0].packages = [];
  fixture.students[0].schedule = [];
  fixture.students[0].days = [];
  fixture.students[0].frequency = 0;
  fixture.vacations = [{ from: "10.01.2026", to: "12.01.2026" }];
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  page.on("dialog", async dialog => { await dialog.accept(); });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="validation-student"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill("05.01.2026");
  await page.locator("#histLastDate").fill("13.02.2026");
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await expect(page.locator("#savePeriodOnlyPackage")).toBeVisible();
  await page.locator("#savePeriodOnlyPackage").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let pkg = saved.students[0].packages[0];
  expect(pkg).toMatchObject({
    historical: true,
    periodOnly: true,
    status: "Завершён",
    firstLessonDate: "05.01.2026",
    endDate: "13.02.2026"
  });
  expect(saved.lessons).toHaveLength(0);

  await page.reload();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.status).toBe("Завершён");
  expect(pkg.firstLessonDate).toBe("05.01.2026");
  expect(pkg.endDate).toBe("13.02.2026");
  expect(saved.vacations).toEqual([{ from: "10.01.2026", to: "12.01.2026" }]);
  expect(saved.lessons).toHaveLength(0);
});

test("исторический periodOnly абонемент без даты окончания не получает автоматически рассчитанную дату", async ({ page }) => {
  const pkg = {
    id: "period-only-start-date",
    historical: true,
    periodOnly: true,
    status: "Активный",
    firstLessonDate: "05.01.2026"
  };
  const fixture = savedPackageValidationFixture(pkg);
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toHaveCount(0);
  const normalized = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")).students[0].packages[0]);
  expect(normalized.status).toBe("Завершён");
  expect(normalized.endDate).toBeUndefined();
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="validation-student"]').click();
  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryList")).toContainText("Исторический абонемент");
  await expect(page.locator("#packageHistoryList")).toContainText("дата окончания не указана");
});


test("выбор даты в мини-календаре переключает доску и календарь на соответствующую рабочую неделю", async ({ page }) => {
  await page.goto("/");
  const target = new Date();
  target.setDate(10);
  target.setMonth(target.getMonth() + 1);
  const targetIso = localDate(target);
  const weekStart = new Date(target);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const expectedDays = ["ПН", "ВТ", "СР", "ЧТ", "ПТ"].map((label, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return label + " " + date.getDate();
  });

  await page.locator('[data-mini-calendar="home"][data-mini-month="next"]').click();
  const targetButton = page.locator('[data-select-schedule-date="' + targetIso + '"]');
  await expect(targetButton).toBeVisible();
  await targetButton.click();

  await expect(page.locator("#homeMiniCalendar .selected-date")).toHaveAttribute("data-select-schedule-date", targetIso);
  await expect(page.locator("#boardView .day-title")).toHaveText(expectedDays);

  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator("#calendarView .time-day-head")).toHaveCount(5);
  const calendarHeaders = await page.locator("#calendarView .time-day-head").allTextContents();
  expect(calendarHeaders.map(value => value.replace(/\\s+/g, " ").trim())).toEqual(
    expectedDays.map(value => value.replace(/^(ПН|ВТ|СР|ЧТ|ПТ) /, day => day[0] + day[1].toLowerCase()).replace(" ", ""))
  );
  await expect(page.locator("#homeMiniCalendar .selected-date")).toHaveAttribute("data-select-schedule-date", targetIso);
});

test("временной диапазон сохраняется в настройках, а сетка расширяется под занятие целиком", async ({ page }) => {
  const lessonDate = localDate(mondayOfCurrentWeek());
  const fixture = {
    version: 1,
    students: [{
      id: "pw-time-range-student",
      name: "Проверка временной сетки",
      status: "Неактивный",
      days: ["Пн"],
      frequency: 1,
      packageSize: 8,
      schedule: [],
      packages: []
    }],
    lessons: [{
      id: "pw-time-range-lesson",
      studentId: "pw-time-range-student",
      date: lessonDate,
      start: "07:30",
      end: "21:30",
      originalDate: lessonDate,
      originalStart: "07:30",
      originalEnd: "21:30",
      status: "Не отмечено"
    }],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12],
    appSettings: {
      historyPackageMode: "dates",
      scheduleStartTime: "08:00",
      scheduleEndTime: "20:00"
    }
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.locator('[data-page="settings"]').click();

  await expect(page.locator("#scheduleStartTime")).toHaveValue("08:00");
  await expect(page.locator("#scheduleEndTime")).toHaveValue("20:00");
  await page.locator("#scheduleStartTime").fill("08:00");
  await page.locator("#scheduleEndTime").fill("20:00");
  await page.locator("#saveScheduleTimeRange").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.appSettings.scheduleStartTime).toBe("08:00");
  expect(saved.appSettings.scheduleEndTime).toBe("20:00");

  await page.locator('[data-page="home"]').click();
  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator("#calendarView .time-label").first()).toHaveText("07:00");
  await expect(page.locator("#calendarView .time-label").last()).toHaveText("21:00");
  const event = page.locator('#calendarView .calendar-event[data-open-lesson="pw-time-range-lesson"]');
  await expect(event).toBeVisible();
  await expect(event).toHaveCSS("top", "30px");
  await expect(event).toHaveCSS("height", "840px");
  await expect(page.locator("#calendarView .time-day-column").first()).toHaveCSS("height", "900px");

  await page.reload();
  await page.locator('[data-page="settings"]').click();
  await expect(page.locator("#scheduleStartTime")).toHaveValue("08:00");
  await expect(page.locator("#scheduleEndTime")).toHaveValue("20:00");
});


test("рабочие дни управляют колонками доски и календаря, а оставшиеся колонки растягиваются и сохраняются", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#boardView .day")).toHaveCount(5);

  await page.locator('[data-page="settings"]').click();
  await expect(page.locator('[data-workday="Пн"]')).toBeChecked();
  await expect(page.locator('[data-workday="Вт"]')).toBeChecked();
  await page.locator('[data-workday="Вт"]').uncheck();
  await page.locator('[data-workday="Сб"]').check();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.workdays).toEqual(["Пн", "Ср", "Чт", "Пт", "Сб"]);

  await page.locator('[data-page="home"]').click();
  const boardDays = page.locator("#boardView .day");
  await expect(boardDays).toHaveCount(5);
  const boardLabels = await page.locator("#boardView .day-title").allTextContents();
  expect(boardLabels.map(value => value.trim().slice(0, 2))).toEqual(["ПН", "СР", "ЧТ", "ПТ", "СБ"]);

  const boardWidths = await boardDays.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().width));
  expect(Math.max(...boardWidths) - Math.min(...boardWidths)).toBeLessThan(2);
  const boardLayout = await page.locator("#boardView").evaluate(element => ({
    width: element.clientWidth,
    gap: parseFloat(getComputedStyle(element).columnGap) || 0
  }));
  const boardTotalWidth = boardWidths.reduce((sum, width) => sum + width, 0) + boardLayout.gap * (boardWidths.length - 1);
  expect(boardTotalWidth).toBeGreaterThanOrEqual(boardLayout.width - 2);

  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator("#calendarView .time-day-head")).toHaveCount(5);
  await expect(page.locator("#calendarView .time-day-column")).toHaveCount(5);
  const calendarLabels = await page.locator("#calendarView .time-day-head strong").allTextContents();
  expect(calendarLabels).toEqual(["Пн", "Ср", "Чт", "Пт", "Сб"]);

  const calendarWidths = await page.locator("#calendarView .time-day-column").evaluateAll(elements => elements.map(element => element.getBoundingClientRect().width));
  expect(Math.max(...calendarWidths) - Math.min(...calendarWidths)).toBeLessThan(2);

  await page.reload();
  await page.locator('[data-page="settings"]').click();
  await expect(page.locator('[data-workday="Вт"]')).not.toBeChecked();
  await expect(page.locator('[data-workday="Сб"]')).toBeChecked();
  await page.locator('[data-page="home"]').click();
  await expect(page.locator("#boardView .day")).toHaveCount(5);
  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator("#calendarView .time-day-head")).toHaveCount(5);
});


test("занятия отображаются по дате и времени, а карточка и значок статуса открывают нужное занятие", async ({ page }) => {
  const monday = mondayOfCurrentWeek();
  const tuesday = new Date(monday);
  tuesday.setDate(tuesday.getDate() + 1);
  const mondayIso = localDate(monday);
  const tuesdayIso = localDate(tuesday);
  const students = [
    { id: "pw-display-late", name: "Позднее занятие", status: "Активный" },
    { id: "pw-display-early", name: "Раннее занятие", status: "Активный" },
    { id: "pw-display-next", name: "Занятие во вторник", status: "Активный" }
  ].map(student => ({
    ...student,
    days: [],
    frequency: 0,
    packageSize: 8,
    schedule: [],
    packages: []
  }));
  const fixture = {
    version: 1,
    students,
    lessons: [
      {
        id: "pw-display-late-lesson", studentId: "pw-display-late", date: mondayIso,
        start: "11:00", end: "12:30", originalDate: mondayIso,
        originalStart: "11:00", originalEnd: "12:30", status: "Не отмечено"
      },
      {
        id: "pw-display-early-lesson", studentId: "pw-display-early", date: mondayIso,
        start: "09:00", end: "10:00", originalDate: mondayIso,
        originalStart: "09:00", originalEnd: "10:00", status: "Не отмечено"
      },
      {
        id: "pw-display-tuesday-lesson", studentId: "pw-display-next", date: tuesdayIso,
        start: "13:15", end: "14:00", originalDate: tuesdayIso,
        originalStart: "13:15", originalEnd: "14:00", status: "Не отмечено"
      }
    ],
    vacations: [],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12],
    appSettings: { historyPackageMode: "dates", scheduleStartTime: "08:00", scheduleEndTime: "20:00" }
  };

  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");

  const boardMonday = page.locator("#boardView .day").filter({ hasText: "ПН" });
  await expect(boardMonday.locator(".lesson-card strong")).toHaveText(["Раннее занятие", "Позднее занятие"]);
  const boardTuesday = page.locator("#boardView .day").filter({ hasText: "ВТ" });
  await expect(boardTuesday.locator(".lesson-card strong")).toHaveText(["Занятие во вторник"]);

  const lateBoardCard = page.locator('#boardView .lesson-card[data-open-lesson="pw-display-late-lesson"]');
  await lateBoardCard.click();
  await expect(page.locator("#lessonModal")).toHaveClass(/open/);
  await expect(page.locator("#lessonModalTitle")).toHaveText("Позднее занятие");
  await expect(page.locator("#lessonNewStart")).toHaveValue("11:00");
  await expect(page.locator("#lessonNewEnd")).toHaveValue("12:30");
  await page.getByRole("button", { name: "Закрыть" }).click();

  await page.locator('[data-view="calendar"]').click();
  const earlyEvent = page.locator('#calendarView .calendar-event[data-open-lesson="pw-display-early-lesson"]');
  const lateEvent = page.locator('#calendarView .calendar-event[data-open-lesson="pw-display-late-lesson"]');
  const tuesdayEvent = page.locator('#calendarView .calendar-event[data-open-lesson="pw-display-tuesday-lesson"]');
  await expect(earlyEvent).toBeVisible();
  await expect(lateEvent).toBeVisible();
  await expect(tuesdayEvent).toBeVisible();
  await expect(earlyEvent).toHaveCSS("top", "60px");
  await expect(earlyEvent).toHaveCSS("height", "60px");
  await expect(lateEvent).toHaveCSS("top", "180px");
  await expect(lateEvent).toHaveCSS("height", "90px");
  await expect(tuesdayEvent).toHaveCSS("top", "315px");
  await expect(tuesdayEvent).toHaveCSS("height", "45px");

  await tuesdayEvent.locator(".lesson-status").click();
  await expect(page.locator("#lessonModal")).toHaveClass(/open/);
  await expect(page.locator("#lessonModalTitle")).toHaveText("Занятие во вторник");
  await expect(page.locator("#lessonNewStart")).toHaveValue("13:15");
  await expect(page.locator("#lessonNewEnd")).toHaveValue("14:00");
});


test("будущая дата начала паузы отклоняется без изменения ученика", async ({ page }) => {
  const today = offsetDate(0);
  const future = offsetDate(2);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-future-start", name: "Проверка будущей паузы", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule,
      scheduleStartDate: offsetDate(-20), historyStartDate: offsetDate(-20),
      scheduleVersions: [{ from: offsetDate(-20), schedule }]
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  let firstLessonPromptDefault = "";
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(displayDate(future));
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-future-start"]').click();
  await page.locator("#studentStatus").selectOption("На паузе");
  await expect(page.locator("#studentStatus")).toHaveValue("Активный");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-future-start");
  expect(student.status).toBe("Активный");
  expect(student.pauseStartDate || "").toBe("");
  expect(student.schedule).toEqual(schedule);
  expect(student.scheduleVersions).toEqual([{ from: offsetDate(-20), schedule }]);
});

test("дата окончания паузы раньше даты начала отклоняется без изменения данных", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-2);
  const invalidEnd = offsetDate(-3);
  const baseEndDate = offsetDate(20);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-invalid-end", name: "Проверка даты окончания", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: today, scheduleVersions: [{ from: today, schedule: [] }],
      packages: [{
        id: "pw-pause-invalid-end-package", size: 8, status: "Активный",
        firstLessonDate: offsetDate(-10), baseEndDate, endDate: baseEndDate,
        pauseExtensionDays: 0, schedule
      }]
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(invalidEnd));
    } else {
      await dialog.accept();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-invalid-end"]').click();
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("На паузе");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-invalid-end");
  expect(student.status).toBe("На паузе");
  expect(student.pauseStartDate).toBe(pauseStart);
  expect(student.pausePeriods || []).toHaveLength(0);
  expect(student.packages[0].pauseExtensionDays).toBe(0);
  expect(student.packages[0].endDate).toBe(baseEndDate);
});

test("занятия ученика не отображаются в доске и календаре во время активной паузы", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-1);
  const oldDate = offsetDate(-30);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-hidden", name: "Занятия на паузе", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: oldDate, historyStartDate: oldDate,
      scheduleVersions: [{ from: oldDate, schedule }, { from: pauseStart, schedule: [] }]
    }],
    lessons: [{
      id: "pw-pause-hidden-lesson", studentId: "pw-pause-hidden",
      date: today, start: "11:00", end: "12:00", originalDate: today,
      originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено"
    }],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await expect(page.locator('#boardView [data-open-lesson="pw-pause-hidden-lesson"]')).toHaveCount(0);
  await page.locator('[data-view="calendar"]').click();
  await expect(page.locator('#calendarView [data-open-lesson="pw-pause-hidden-lesson"]')).toHaveCount(0);
});

test("срок абонемента не меняется, пока пауза ещё продолжается", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-4);
  const baseEndDate = offsetDate(20);
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-freeze-end", name: "Заморозка срока", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: today, scheduleVersions: [{ from: today, schedule: [] }],
      packages: [{
        id: "pw-pause-freeze-end-package", size: 8, status: "Активный",
        firstLessonDate: offsetDate(-10), baseEndDate, endDate: baseEndDate,
        pauseExtensionDays: 0, schedule
      }]
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-freeze-end");
  expect(student.status).toBe("На паузе");
  expect(student.pauseStartDate).toBe(pauseStart);
  expect(student.packages[0].baseEndDate).toBe(baseEndDate);
  expect(student.packages[0].endDate).toBe(baseEndDate);
  expect(student.packages[0].pauseExtensionDays).toBe(0);
});

test("восстановленное расписание не применяется до подтверждения кнопкой сохранения", async ({ page }) => {
  let firstLessonPromptDefault = "";
  const today = offsetDate(0);
  const tomorrow = offsetDate(1);
  const pauseStart = offsetDate(-3);
  const oldDate = offsetDate(-30);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-pending", name: "Ожидание сохранения", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: today, historyStartDate: oldDate,
      scheduleVersions: [{ from: oldDate, schedule }, { from: today, schedule: [] }]
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "prompt" && dialog.message().includes("первого занятия после паузы")) {
      firstLessonPromptDefault = dialog.defaultValue();
      await dialog.accept(displayDate(tomorrow));
    } else {
      await dialog.accept();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-pending"]').click();
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("Активный");
  expect(firstLessonPromptDefault).toBe(displayDate(today));

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students.find(item => item.id === "pw-pause-pending");
  expect(student.scheduleRestorePending).toBe(true);
  expect(student.schedule).toEqual([]);
  expect(student.days).toEqual([]);
  expect(student.frequency).toBe(0);
  expect(student.scheduleVersions.at(-1)).toEqual({ from: today, schedule: [] });
  expect(saved.lessons.filter(item => item.studentId === "pw-pause-pending" && compareDateValues(item.date, tomorrow) >= 0)).toHaveLength(0);

  await page.locator("#saveStudentSchedule").click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  student = saved.students.find(item => item.id === "pw-pause-pending");
  expect(student.scheduleRestorePending).toBe(false);
  expect(student.schedule).toEqual(schedule);
  expect(student.days).toEqual(["Пн", "Чт"]);
  expect(student.frequency).toBe(2);
  expect(student.scheduleVersions.at(-1)).toEqual({ from: tomorrow, schedule });
});



test("выход из паузы сохраняет выбранный статус «Неактивный»", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-3);
  const oldDate = offsetDate(-30);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-inactive", name: "Неактивный после паузы", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: today, historyStartDate: oldDate,
      scheduleVersions: [{ from: oldDate, schedule }, { from: pauseStart, schedule: [] }],
      packages: []
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(displayDate(today));
    else if (dialog.type() === "confirm") await dialog.dismiss();
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-inactive"]').click();
  await page.locator("#studentStatus").selectOption("Неактивный");

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students.find(item => item.id === "pw-pause-inactive");
  expect(student.status).toBe("Неактивный");
  expect(student.pauseStartDate).toBe("");
  expect(student.pausePeriods).toContainEqual({ from: pauseStart, to: today });
  expect(student.days).toEqual([]);
  expect(student.frequency).toBe(0);
  expect(student.schedule).toEqual([]);

  await page.reload();
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-inactive"]').click();
  await expect(page.locator("#studentStatus")).toHaveValue("Неактивный");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  student = saved.students.find(item => item.id === "pw-pause-inactive");
  expect(student.status).toBe("Неактивный");
  expect(student.frequency).toBe(0);
});

test("неактивный ученик с пустым расписанием и нулевой частотой загружается", async ({ page }) => {
  const fixture = {
    version: 1,
    students: [{
      id: "pw-inactive-empty-schedule", name: "Неактивный без расписания",
      status: "Неактивный", days: [], frequency: 0, packageSize: 8,
      schedule: [], scheduleVersions: [], packages: []
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-inactive-empty-schedule"]').click();
  await expect(page.locator("#studentStatus")).toHaveValue("Неактивный");
  await expect(page.locator("#profileFrequency")).toHaveText("0");
});

test("первое занятие legacy-абонемента определяется по календарному порядку дат", async ({ page }) => {
  const fixture = valeriaFixture();
  const student = fixture.students[0];
  student.id = "pw-legacy-date-order";
  student.name = "Проверка старого абонемента";
  delete student.packages;
  fixture.lessons = [
    { id: "pw-legacy-december", studentId: student.id, date: "02.12.2026", originalDate: "02.12.2026", status: "Проведено", start: "11:00", end: "12:00" },
    { id: "pw-legacy-november", studentId: student.id, date: "15.11.2026", originalDate: "15.11.2026", status: "Проведено", start: "11:00", end: "12:00" }
  ];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.locator('[data-page="students"]').click();
  await page.locator('[data-student-id="pw-legacy-date-order"]').click();
  await expect(page.locator("#activePackageCard .active-package-subtitle")).toHaveText("15.11.2026 — 24.12.2026");
});

test("после паузы нельзя восстановить расписание с датой первого занятия в прошлом", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-2);
  const pastDate = offsetDate(-15);
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-past-first-lesson", name: "Проверка прошедшей даты", status: "На паузе",
      pauseStartDate: pauseStart, pauseScheduleSnapshot: schedule,
      days: [], frequency: 0, packageSize: 8, schedule: [],
      scheduleStartDate: offsetDate(-20),
      scheduleVersions: [{ from: offsetDate(-20), schedule: [] }]
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(displayDate(today));
    } else if (dialog.type() === "prompt" && dialog.message().includes("первого занятия после паузы")) {
      await dialog.accept(displayDate(pastDate));
    } else {
      await dialog.accept();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-past-first-lesson"]').click();
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#studentStatus")).toHaveValue("На паузе");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-past-first-lesson");
  expect(student.status).toBe("На паузе");
  expect(student.pauseStartDate).toBe(pauseStart);
  expect(student.pausePeriods || []).toHaveLength(0);
});

test("Backspace после разделителя даты и времени удаляет цифру, сохраняя разделитель", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { initDateInputs } = await import("/js/date-inputs.js");
    initDateInputs();
    const date = document.createElement("input");
    date.type = "text";
    date.setAttribute("data-date-input", "");
    date.value = "12.34.2026";
    document.body.append(date);
    date.setSelectionRange(3, 3);
    date.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
    const dateAfterBackspace = { value: date.value, caret: date.selectionStart };
    date.setSelectionRange(1, 1);
    date.setRangeText("2", 1, 1, "end");
    date.dispatchEvent(new Event("input", { bubbles: true }));
    const dateAfterRetyping = date.value;

    const time = document.createElement("input");
    time.type = "text";
    time.setAttribute("data-time-input", "");
    time.value = "12:34";
    document.body.append(time);
    time.setSelectionRange(3, 3);
    time.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
    return {
      dateAfterBackspace,
      dateAfterRetyping,
      timeAfterBackspace: time.value,
      timeCaret: time.selectionStart
    };
  });
  expect(result.dateAfterBackspace).toEqual({ value: "1.34.2026", caret: 1 });
  expect(result.dateAfterRetyping).toBe("12.34.2026");
  expect(result.timeAfterBackspace).toBe("1:34");
  expect(result.timeCaret).toBe(1);
});

test("Delete перед разделителем даты и времени удаляет следующую цифру, сохраняя разделитель", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { initDateInputs } = await import("/js/date-inputs.js");
    initDateInputs();
    const date = document.createElement("input");
    date.type = "text";
    date.setAttribute("data-date-input", "");
    date.value = "12.34.2026";
    document.body.append(date);
    date.setSelectionRange(2, 2);
    date.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    const dateAfterDelete = { value: date.value, caret: date.selectionStart };

    const time = document.createElement("input");
    time.type = "text";
    time.setAttribute("data-time-input", "");
    time.value = "12:34";
    document.body.append(time);
    time.setSelectionRange(2, 2);
    time.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    return {
      dateAfterDelete,
      timeAfterDelete: time.value,
      timeCaret: time.selectionStart
    };
  });
  expect(result.dateAfterDelete).toEqual({ value: "12.4.2026", caret: 2 });
  expect(result.timeAfterDelete).toBe("12:4");
  expect(result.timeCaret).toBe(2);
});

test("все даты хранятся в формате ДД.ММ.ГГГГ и корректно сравниваются", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("teacherCabinetDataV1"));
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const data = await import("/js/data.js?v=20261218-5");
    data.saveAppData();
    const saved = JSON.parse(localStorage.getItem("teacherCabinetDataV1"));
    const dateValues = [];
    const dateKeys = /(^date$|Date$|^from$|^to$|^createdAt$)/;
    const visit = value => {
      if (Array.isArray(value)) return value.forEach(visit);
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        if (dateKeys.test(key) && child) dateValues.push({ key, value: child });
        visit(child);
      }
    };
    visit(saved);
    return {
      savedDate: data.formatLocalDate(new Date(2026, 11, 5)),
      validLeapDay: data.isValidDateValue("29.02.2028"),
      invalidLeapDay: data.isValidDateValue("29.02.2027"),
      chronologicalOrder: [
        data.compareDateValues("15.12.2026", "28.02.2027") < 0,
        data.compareDateValues("28.02.2027", "01.03.2027") < 0
      ],
      parsedDate: data.formatLocalDate(data.parseLocalDate("05.12.2026")),
      dateValues
    };
  });
  expect(result.savedDate).toBe("05.12.2026");
  expect(result.parsedDate).toBe("05.12.2026");
  expect(result.validLeapDay).toBe(true);
  expect(result.invalidLeapDay).toBe(false);
  expect(result.chronologicalOrder).toEqual([true, true]);
  expect(result.dateValues.length).toBeGreaterThan(0);
  for (const item of result.dateValues) {
    expect(item.value).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  }
});


test("форма нового абонемента подставляет расписание ученика и показывает обязательные поля", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-form-fields";
  fixture.students[0].name = "Проверка полей формы";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-form-fields"]').click();
  await page.locator("#togglePackageBuilder").click();

  await expect(page.locator("#histFirstDate")).toBeVisible();
  await expect(page.locator("#histFirstDate")).toHaveAttribute("placeholder", "ДД.ММ.ГГГГ");
  await expect(page.locator("#packagePaymentDate")).toHaveAttribute("placeholder", "ДД.ММ.ГГГГ");
  await expect(page.locator("#newPackageDuration")).toHaveAttribute("min", "1");
  await expect(page.locator("#newPackageDuration")).toHaveAttribute("step", "1");
  await expect(page.locator("#packageLessonDuration")).toHaveValue("60 минут");
  await expect(page.locator("#packageLessonDuration")).toHaveAttribute("readonly", "");

  const rows = page.locator("#packageScheduleEditor .package-schedule-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator("[data-package-day]")).toHaveAttribute("data-day", "Пн");
  await expect(rows.nth(0).locator("[data-package-start]")).toHaveValue("11:00");
  await expect(rows.nth(0).locator("[data-package-end]")).toHaveValue("12:00");
  await expect(rows.nth(1).locator("[data-package-day]")).toHaveAttribute("data-day", "Чт");
  await expect(rows.nth(1).locator("[data-package-start]")).toHaveValue("11:00");
  await expect(rows.nth(1).locator("[data-package-end]")).toHaveValue("12:00");
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
});

test("расчёт нового абонемента требует размер и дату первого занятия в выбранный день", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-required-fields";
  fixture.students[0].name = "Проверка обязательных полей";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packageSize = null;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-required-fields"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#newPackageDuration").fill("40");

  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();
  expect(message).toContain("Выберите количество занятий в абонементе");
  await expect(page.locator("#packagePreview")).toBeEmpty();
  await expect(page.locator("#saveNewPackage")).toBeDisabled();

  await page.locator("#newPackageSizeTrigger").click();
  await page.locator('#newPackageSizeMenu [data-value="8"]').click();
  const wrongDate = parseDateValue(nextMonday());
  wrongDate.setDate(wrongDate.getDate() + 1);
  await page.locator("#histFirstDate").fill(displayDate(localDate(wrongDate)));

  message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();
  expect(message).toContain("Дата первого занятия должна совпадать");
  await expect(page.locator("#packagePreview")).toBeEmpty();
  await expect(page.locator("#saveNewPackage")).toBeDisabled();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-package-required-fields").packages).toEqual([]);
});

test("расчёт учитывает граничный срок: 24 дней недостаточно, 25 дней хватает для восьми занятий", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-boundary";
  fixture.students[0].name = "Проверка границы срока";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-boundary"]').click();
  await page.locator("#togglePackageBuilder").click();
  const firstDate = nextMonday();
  await page.locator("#histFirstDate").fill(displayDate(firstDate));
  await page.locator("#newPackageDuration").fill("24");

  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();
  expect(message).toContain("Не удалось разместить все 8 занятий");
  await expect(page.locator("#saveNewPackage")).toBeDisabled();

  await page.locator("#newPackageDuration").fill("25");
  await page.locator("#calculatePackageDates").click();
  await expect(page.locator("#packagePreview .package-preview-list li")).toHaveCount(8);
  const lastLesson = parseDateValue(firstDate);
  lastLesson.setDate(lastLesson.getDate() + 24);
  await expect(page.locator("#packagePreview")).toContainText(displayDate(localDate(lastLesson)));
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
});

test("изменение времени после расчёта требует пересчёта и сохраняет обновлённое время", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-time-change";
  fixture.students[0].name = "Проверка изменения времени";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-time-change"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#calculatePackageDates").click();
  await expect(page.locator("#saveNewPackage")).toBeEnabled();

  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("12:00");
  await expect(page.locator("#packageScheduleEditor [data-package-end]").nth(0)).toHaveValue("13:00");
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
  await expect(page.locator("#packagePreview")).toBeEmpty();

  page.once("dialog", async dialog => { expect(dialog.type()).toBe("confirm"); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();
  await expect(page.locator("#packagePreview")).toContainText("12:00–13:00");
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#saveNewPackage").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-time-change");
  expect(student.packages).toHaveLength(1);
  expect(student.packages[0].schedule[0]).toMatchObject({ day: "Пн", start: "12:00", end: "13:00" });
  const firstLesson = saved.lessons.find(item => item.packageId === student.packages[0].id);
  expect(firstLesson).toMatchObject({ start: "12:00", end: "13:00" });
});

test("сохранение рассчитанного абонемента требует корректную дату оплаты", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-payment-required";
  fixture.students[0].name = "Проверка даты оплаты";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-payment-required"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#calculatePackageDates").click();

  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator("#saveNewPackage").click();
  expect(message).toContain("Укажите дату оплаты абонемента");
  await expect(page.locator("#packageBuilder")).toHaveClass(/open/);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-package-payment-required").packages).toEqual([]);
});


test("абонемент на 12 занятий корректно рассчитывается при трёх днях в неделю", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-three-days";
  fixture.students[0].name = "Проверка трёх дней";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-three-days"]').click();
  await page.locator("#togglePackageBuilder").click();

  await page.locator("#newPackageFrequencyTrigger").click();
  await page.locator('#newPackageFrequencyMenu [data-value="3"]').click();
  await expect(page.locator("#packageScheduleEditor .package-schedule-row")).toHaveCount(3);
  await page.locator("#newPackageSizeTrigger").click();
  await page.locator('#newPackageSizeMenu [data-value="12"]').click();

  const rows = page.locator("#packageScheduleEditor .package-schedule-row");
  for (const row of await rows.all()) {
    await row.locator("[data-package-start]").fill("11:00");
    await expect(row.locator("[data-package-end]")).toHaveValue("12:00");
  }
  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#newPackageDuration").fill("25");
  await page.locator("#packagePaymentDate").fill(displayDate(localDate(new Date())));
  page.once("dialog", async dialog => { expect(dialog.type()).toBe("confirm"); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();

  await expect(page.locator("#packagePreview .package-preview-list li")).toHaveCount(12);
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#saveNewPackage").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-three-days");
  expect(student.packages[0].size).toBe(12);
  expect(student.packages[0].schedule).toHaveLength(3);
  expect(new Set(student.packages[0].schedule.map(item => item.day)).size).toBe(3);
  expect(saved.lessons.filter(item => item.packageId === student.packages[0].id)).toHaveLength(12);
});

test("расчёт не принимает время начала, при котором урок выходит за пределы суток", async ({ page }) => {
  const fixture = valeriaFixture();
  fixture.students[0].id = "pw-package-time-boundary";
  fixture.students[0].name = "Проверка границы времени";
  fixture.students[0].lessonDuration = 60;
  fixture.students[0].packages = [];
  fixture.lessons = [];
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-time-boundary"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(displayDate(nextMonday()));
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("23:30");

  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator("#calculatePackageDates").click();
  expect(message).toContain("Введите корректное время начала занятия");
  await expect(page.locator("#packagePreview")).toBeEmpty();
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
});



async function editStudentSchedule(page, schedule) {
  const rows = page.locator("#studentScheduleEditor .student-schedule-row");
  for (let index = 0; index < schedule.length; index++) {
    await rows.nth(index).locator("[data-schedule-day-trigger]").click();
    await rows.nth(index).locator('[data-schedule-day-choice="' + index + '"][data-day="' + schedule[index].day + '"]').click();
    await rows.nth(index).locator("[data-schedule-start]").fill(schedule[index].start);
    await rows.nth(index).locator("[data-schedule-end]").fill(schedule[index].end);
  }
}

function scheduleChangeFixture({ ownPackageConflict = false } = {}) {
  const oldSchedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const newSchedule = [
    { day: "Вт", start: "15:00", end: "16:00" },
    { day: "Пт", start: "15:00", end: "16:00" }
  ];
  const conflictDate = new Date();
  conflictDate.setHours(0, 0, 0, 0);
  conflictDate.setDate(conflictDate.getDate() + ((2 - conflictDate.getDay() + 7) % 7 || 7));
  const conflictDateValue = localDate(conflictDate);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-schedule-change-owner", name: "Ученик изменения", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule: oldSchedule,
      scheduleStartDate: offsetDate(-30), historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: oldSchedule }],
      packages: [{ id: "pw-schedule-change-package", size: 8, status: "Активный",
        firstLessonDate: offsetDate(-10), endDate: offsetDate(30), schedule: oldSchedule }]
    }],
    lessons: [
      { id: "pw-schedule-change-old", studentId: "pw-schedule-change-owner",
        date: offsetDate(1), start: "11:00", end: "12:00", status: "Не отмечено" },
      ...(ownPackageConflict ? [{
        id: "pw-schedule-change-own-package", studentId: "pw-schedule-change-owner",
        packageId: "pw-schedule-change-package", date: conflictDateValue,
        start: "15:30", end: "16:30", status: "Не отмечено"
      }] : [])
    ],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  if (!ownPackageConflict) {
    fixture.students.push({
      id: "pw-schedule-change-other", name: "Другой ученик", status: "Активный",
      days: ["Вт"], frequency: 1, packageSize: 8,
      schedule: [{ day: "Вт", start: "15:30", end: "16:30" }],
      scheduleStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: [{ day: "Вт", start: "15:30", end: "16:30" }] }],
      packages: []
    });
  }
  return { fixture, newSchedule, conflictDateValue };
}

test("конфликт с регулярным расписанием другого ученика полностью отменяет изменение расписания", async ({ page }) => {
  const { fixture, newSchedule } = scheduleChangeFixture();
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  const dialogs = [];
  page.on("dialog", async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    if (dialog.type() === "prompt") await dialog.accept(displayDate(offsetDate(0)));
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-schedule-change-owner"]').click();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  await editStudentSchedule(page, newSchedule);
  await page.locator("#saveStudentSchedule").click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(dialogs.some(item => item.message.includes("обнаружен конфликт") && item.message.includes("Другой ученик"))).toBe(true);
  expect(after.students.find(item => item.id === "pw-schedule-change-owner").schedule).toEqual(before.students.find(item => item.id === "pw-schedule-change-owner").schedule);
  expect(after.students.find(item => item.id === "pw-schedule-change-owner").scheduleVersions).toEqual(before.students.find(item => item.id === "pw-schedule-change-owner").scheduleVersions);
  expect(after.lessons).toEqual(before.lessons);
});

test("конфликт с занятием по абонементу самого ученика полностью отменяет изменение расписания", async ({ page }) => {
  const { fixture, newSchedule } = scheduleChangeFixture({ ownPackageConflict: true });
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  const dialogs = [];
  page.on("dialog", async dialog => {
    dialogs.push(dialog.message());
    if (dialog.type() === "prompt") await dialog.accept(displayDate(offsetDate(0)));
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-schedule-change-owner"]').click();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  await editStudentSchedule(page, newSchedule);
  await page.locator("#saveStudentSchedule").click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(dialogs.some(message => message.includes("обнаружен конфликт") && message.includes("Ученик изменения"))).toBe(true);
  expect(after.students.find(item => item.id === "pw-schedule-change-owner").scheduleVersions).toEqual(before.students.find(item => item.id === "pw-schedule-change-owner").scheduleVersions);
  expect(after.lessons).toEqual(before.lessons);
});

test("изменение расписания разрешено задним числом и пересоздаёт обычные занятия с выбранной даты", async ({ page }) => {
  const oldSchedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const newSchedule = [
    { day: "Вт", start: "15:00", end: "16:00" },
    { day: "Пт", start: "15:00", end: "16:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-schedule-past-date", name: "Проверка даты в прошлом", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule: oldSchedule,
      scheduleStartDate: offsetDate(-30), historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: oldSchedule }],
      packages: []
    }],
    lessons: [
      { id: "pw-schedule-past-old", studentId: "pw-schedule-past-date",
        date: offsetDate(-1), start: "11:00", end: "12:00", status: "Не отмечено" },
      { id: "pw-schedule-past-future", studentId: "pw-schedule-past-date",
        date: offsetDate(1), start: "11:00", end: "12:00", status: "Не отмечено" },
      { id: "pw-schedule-past-done", studentId: "pw-schedule-past-date",
        date: offsetDate(1), start: "11:00", end: "12:00", status: "Проведено" },
      { id: "pw-schedule-past-burned", studentId: "pw-schedule-past-date",
        date: offsetDate(2), start: "11:00", end: "12:00", status: "Сгорело" }
    ],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  const selectedDate = offsetDate(-2);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(displayDate(selectedDate));
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-schedule-past-date"]').click();
  await editStudentSchedule(page, newSchedule);
  await page.locator("#saveStudentSchedule").click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-schedule-past-date");
  expect(student.scheduleVersions.at(-1)).toEqual({ from: selectedDate, schedule: newSchedule });
  expect(saved.lessons.some(item => item.id === "pw-schedule-past-old")).toBe(false);
  expect(saved.lessons.some(item => item.id === "pw-schedule-past-future")).toBe(false);
  expect(saved.lessons.find(item => item.id === "pw-schedule-past-done")?.status).toBe("Проведено");
  expect(saved.lessons.find(item => item.id === "pw-schedule-past-burned")?.status).toBe("Сгорело");
  expect(saved.lessons.some(item => item.studentId === "pw-schedule-past-date" &&
    item.start === "15:00" && item.end === "16:00" &&
    compareDateValues(item.date, selectedDate) >= 0)).toBe(true);
});


function transferFixture({ size = 8, count = 4 } = {}) {
  const schedule = [{ day: "Пн", start: "11:00", end: "12:00" }, { day: "Чт", start: "11:00", end: "12:00" }];
  const dates = ["07.12.2026", "10.12.2026", "14.12.2026", "17.12.2026", "21.12.2026", "24.12.2026"];
  const packageId = "pw-transfer-package";
  const lessons = dates.slice(0, count).map((date, index) => ({
    id: "pw-transfer-lesson-" + (index + 1), studentId: "pw-transfer-student", packageId,
    date, start: "11:00", end: "12:00", originalDate: date, originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено"
  }));
  return {
    version: 1,
    students: [{
      id: "pw-transfer-student", name: "Тест переноса", status: "Активный", days: ["Пн", "Чт"],
      frequency: 2, packageSize: size, lessonDuration: 60, schedule,
      scheduleStartDate: "07.12.2026", historyStartDate: "07.12.2026",
      scheduleVersions: [{ from: "07.12.2026", schedule }],
      packages: [{
        id: packageId, number: 1, size, price: 8000, status: "Активный",
        firstLessonDate: "07.12.2026", baseEndDate: "15.01.2027", endDate: "15.01.2027",
        schedule, transferEvents: []
      }]
    }],
    lessons, vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12],
    account: { firstName: "Имя", lastName: "Фамилия", avatarEmoji: "Ф", photoDataUrl: "" },
    appSettings: { historyPackageMode: "dates", lessonDurationOptions: [45, 60, 90], enabledLessonDurations: [45, 60, 90], scheduleStartTime: "10:00", scheduleEndTime: "23:00" }
  };
}
async function openTransferStudent(page, fixture) {
  await page.addInitScript(data => {
    if (!localStorage.getItem("teacherCabinetDataV1")) localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
  }, fixture);
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-transfer-student"]').click();
}

test("перенос из карточки требует причину и отдельно учитывает форс-мажор", async ({ page }) => {
  await openTransferStudent(page, transferFixture());
  const id = "pw-transfer-lesson-1";
  await choosePackageStatus(page, id, "Перенести на");
  const input = page.locator('[data-transfer-date-input="' + id + '"]');
  await fillMaskedDate(input, "10.12.2026");
  let message = "";
  page.once("dialog", async dialog => { message = dialog.message(); await dialog.accept(); });
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  expect(message).toContain("Выберите причину переноса");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Форс-мажор");
  await expect(input).toHaveValue("10.12.2026");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(1);
  expect(saved.students[0].packages[0].transferEvents[0].reason).toBe("Форс-мажор");
  expect(saved.lessons[0]).toMatchObject({ status: "Перенесено", transferReason: "Форс-мажор", date: "10.12.2026" });
  await expect(page.locator("#activePackageCard")).toContainText("Всего переносов");
});

test("форс-мажор не расходует лимит обычных переносов", async ({ page }) => {
  await openTransferStudent(page, transferFixture());
  const dialogs = [];
  page.on("dialog", async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  const forceId = "pw-transfer-lesson-1";
  await choosePackageStatus(page, forceId, "Перенести на");
  await page.locator('[data-transfer-reason="' + forceId + '"]').selectOption("Форс-мажор");
  await fillMaskedDate(page.locator('[data-transfer-date-input="' + forceId + '"]'), "10.12.2026");
  await page.locator('[data-confirm-package-transfer="' + forceId + '"]').click();
  const ordinaryId = "pw-transfer-lesson-2";
  await choosePackageStatus(page, ordinaryId, "Перенести на");
  await page.locator('[data-transfer-reason="' + ordinaryId + '"]').selectOption("Перенос");
  await fillMaskedDate(page.locator('[data-transfer-date-input="' + ordinaryId + '"]'), "17.12.2026");
  await page.locator('[data-confirm-package-transfer="' + ordinaryId + '"]').click();
  expect(dialogs.filter(item => item.type === "confirm")).toHaveLength(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const events = saved.students[0].packages[0].transferEvents;
  expect(events).toHaveLength(2);
  expect(events.filter(item => item.reason === "Форс-мажор")).toHaveLength(1);
  expect(events.filter(item => item.reason === "Перенос")).toHaveLength(1);
  expect(saved.lessons.find(item => item.id === ordinaryId)).toMatchObject({ date: "17.12.2026", status: "Перенесено" });
});

test("цепочка 3→5→3→7 считает один активный перенос и сохраняет историю", async ({ page }) => {
  await openTransferStudent(page, transferFixture());
  const id = "pw-transfer-lesson-1";
  await choosePackageStatus(page, id, "Перенести на");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Перенос");
  await fillMaskedDate(page.locator('[data-transfer-date-input="' + id + '"]'), "10.12.2026");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  await choosePackageStatus(page, id, "Перенести на");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Перенос");
  await fillMaskedDate(page.locator('[data-transfer-date-input="' + id + '"]'), "07.12.2026");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  await choosePackageStatus(page, id, "Перенести на");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Перенос");
  await fillMaskedDate(page.locator('[data-transfer-date-input="' + id + '"]'), "14.12.2026");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(1);
  expect(saved.lessons[0].date).toBe("14.12.2026");
  expect(saved.lessons[0].transferHistory).toHaveLength(3);
  expect(saved.students[0].packages[0].transferEvents[0].history).toHaveLength(1);
});

test("перенос из окна занятия проходит через тот же механизм и сохраняет причину", async ({ page }) => {
  const fixture = transferFixture();
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  await page.goto("/");
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("open-student-lesson", { detail: { id: "pw-transfer-lesson-1" } })));
  await expect(page.locator("#lessonModal")).toHaveClass(/open/);
  await page.locator("#lessonStatus").selectOption("Перенесено");
  await fillMaskedDate(page.locator("#lessonNewDate"), "10.12.2026");
  await page.locator("#lessonTransferReason").selectOption("Форс-мажор");
  await page.locator('#lessonForm button[type="submit"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(1);
  expect(saved.students[0].packages[0].transferEvents[0].reason).toBe("Форс-мажор");
  expect(saved.lessons[0]).toMatchObject({ status: "Перенесено", transferReason: "Форс-мажор", date: "10.12.2026" });
});

test("изменение причины обновляет статистику без создания второго переноса", async ({ page }) => {
  await openTransferStudent(page, transferFixture());
  const id = "pw-transfer-lesson-1";
  await choosePackageStatus(page, id, "Перенести на");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Перенос");
  await page.locator('[data-transfer-date-input="' + id + '"]').fill("10.12.2026");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  await choosePackageStatus(page, id, "Перенести на");
  await page.locator('[data-transfer-reason="' + id + '"]').selectOption("Форс-мажор");
  await page.locator('[data-confirm-package-transfer="' + id + '"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(1);
  expect(saved.students[0].packages[0].transferEvents[0].reason).toBe("Форс-мажор");
  expect(saved.lessons[0].transferHistory).toHaveLength(2);
});

test("сгоревшее занятие не сдвигает последующие занятия", async ({ page }) => {
  await openTransferStudent(page, transferFixture({ size: 4, count: 4 }));
  await choosePackageStatus(page, "pw-transfer-lesson-1", "Сгорело");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons.map(item => item.date)).toEqual(["07.12.2026", "10.12.2026", "14.12.2026", "17.12.2026"]);
  expect(saved.lessons[0].status).toBe("Сгорело");
  expect(saved.students[0].packages[0].transferEvents).toEqual([]);
});


test("изменение расписания перестраивает будущие занятия активного абонемента и сохраняет историю переноса", async ({ page }) => {
  const oldSchedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const newSchedule = [
    { day: "Вт", start: "15:00", end: "16:00" },
    { day: "Пт", start: "15:00", end: "16:00" }
  ];
  const today = offsetDate(0);
  const firstFuture = offsetDate(1);
  const secondOriginal = offsetDate(2);
  const secondMoved = offsetDate(4);
  const packageId = "pw-schedule-active-package";
  const transferredLessonId = "pw-schedule-transferred-lesson";
  const fixture = {
    version: 1,
    students: [{
      id: "pw-schedule-active-owner", name: "Проверка активного абонемента", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule: oldSchedule,
      scheduleStartDate: offsetDate(-20), historyStartDate: offsetDate(-20),
      scheduleVersions: [{ from: offsetDate(-20), schedule: oldSchedule }],
      packages: [{
        id: packageId, number: 1, size: 8, status: "Активный",
        firstLessonDate: offsetDate(-20), baseEndDate: offsetDate(39), endDate: offsetDate(39),
        schedule: oldSchedule,
        transferEvents: [{
          id: "pw-schedule-transfer-event", lessonId: transferredLessonId,
          createdAt: today, reason: "Перенос", affectedLessonIds: [transferredLessonId],
          history: [{ fromDate: secondOriginal, toDate: secondMoved, reason: "Перенос", changedAt: today }]
        }]
      }]
    }],
    lessons: [
      { id: "pw-schedule-completed", studentId: "pw-schedule-active-owner", packageId,
        date: offsetDate(-2), originalDate: offsetDate(-2), start: "11:00", end: "12:00",
        originalStart: "11:00", originalEnd: "12:00", status: "Проведено" },
      { id: "pw-schedule-future-1", studentId: "pw-schedule-active-owner", packageId,
        date: firstFuture, originalDate: firstFuture, start: "11:00", end: "12:00",
        originalStart: "11:00", originalEnd: "12:00", status: "Не отмечено" },
      { id: transferredLessonId, studentId: "pw-schedule-active-owner", packageId,
        date: secondMoved, originalDate: secondOriginal, start: "11:00", end: "12:00",
        originalStart: "11:00", originalEnd: "12:00", status: "Перенесено",
        transferEventId: "pw-schedule-transfer-event", transferReason: "Перенос",
        transferHistory: [{ fromDate: secondOriginal, toDate: secondMoved, status: "Перенесено", reason: "Перенос" }] }
    ],
    vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12],
    appSettings: {
      historyPackageMode: "dates", lessonDurationOptions: [45, 60, 90],
      enabledLessonDurations: [45, 60, 90], scheduleStartTime: "10:00", scheduleEndTime: "23:00"
    }
  };
  await page.addInitScript(data => localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data)), fixture);
  page.on("dialog", async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(displayDate(today));
    else await dialog.accept();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-schedule-active-owner"]').click();
  await editStudentSchedule(page, newSchedule);
  await page.locator("#saveStudentSchedule").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-schedule-active-owner");
  const pkg = student.packages[0];
  const completed = saved.lessons.find(item => item.id === "pw-schedule-completed");
  const ordinary = saved.lessons.find(item => item.id === "pw-schedule-future-1");
  const transferred = saved.lessons.find(item => item.id === transferredLessonId);
  const expectedDates = [];
  const cursor = parseDateValue(today);
  for (let guard = 0; guard < 40 && expectedDates.length < 2; guard++) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    if (newSchedule.some(item => item.day === day)) expectedDates.push(localDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  expect(pkg.schedule).toEqual(newSchedule);
  expect(completed.date).toBe(offsetDate(-2));
  expect(ordinary.date).toBe(expectedDates[0]);
  expect(transferred.date).toBe(expectedDates[1]);
  expect(transferred).toMatchObject({
    status: "Перенесено", transferEventId: "pw-schedule-transfer-event",
    transferReason: "Перенос", originalDate: expectedDates[1]
  });
  expect(transferred.transferHistory.some(item => item.reason === "Перенос")).toBe(true);
  expect(transferred.transferHistory.some(item => item.reason === "Изменение расписания")).toBe(true);
  expect(pkg.transferEvents).toHaveLength(1);
  expect(pkg.transferEvents[0].id).toBe("pw-schedule-transfer-event");
  expect(pkg.transferEvents[0].history.some(item => item.reason === "Перенос")).toBe(true);
  expect(pkg.transferEvents[0].history.some(item => item.reason === "Изменение расписания")).toBe(true);
});


test("размер активного абонемента нельзя изменить после активации", async ({ page }) => {
  await openTransferStudent(page, transferFixture({ size: 8, count: 4 }));
  const sizeSelect = page.locator("#profilePackageSize");
  await expect(sizeSelect).toBeDisabled();
  await page.evaluate(() => {
    const select = document.getElementById("profilePackageSize");
    select.disabled = false;
    select.value = "12";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].size).toBe(8);
  await expect(sizeSelect).toHaveValue("8");
});

test("после истечения срока занятия сгорают, а разрешённое занятие остаётся в старом абонементе до проведения", async ({ page }) => {
  const fixture = transferFixture({ size: 4, count: 4 });
  const schedule = fixture.students[0].schedule;
  const endDate = offsetDate(-1);
  fixture.students[0].packages[0].baseEndDate = endDate;
  fixture.students[0].packages[0].endDate = endDate;
  fixture.students[0].packages.push({
    id: "pw-expiry-next-package", number: 2, size: 8, price: 8000,
    paymentDate: offsetDate(0), status: "Ожидает активации"
  });
  await openTransferStudent(page, fixture);
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons.every(item => item.status === "Сгорело")).toBe(true);
  await page.locator("#showPackageHistory").click();
  await expect(page.locator('[data-activate-package="pw-expiry-next-package"]')).toBeVisible();
  await page.locator("#closePackageHistory").click();

  const lessonId = "pw-transfer-lesson-1";
  const afterExpiry = nextDateForSchedule(endDate, schedule);
  await choosePackageStatus(page, lessonId, "Перенести на");
  const dateInput = page.locator('[data-transfer-date-input="' + lessonId + '"]');
  await fillMaskedDate(dateInput, afterExpiry);
  await page.locator('[data-transfer-reason="' + lessonId + '"]').selectOption("Перенос");
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-confirm-package-transfer="' + lessonId + '"]').click();

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const authorized = saved.lessons.find(item => item.id === lessonId);
  expect(authorized).toMatchObject({
    status: "Перенесено", date: afterExpiry, authorizedAfterExpiry: true
  });
  expect(saved.lessons.filter(item => item.id !== lessonId).every(item => item.status === "Сгорело")).toBe(true);
  expect(saved.students[0].packages[0].transferEvents[0].affectedLessonIds).toEqual([lessonId]);

  await page.locator("#showPackageHistory").click();
  await expect(page.locator('[data-activate-package="pw-expiry-next-package"]')).toHaveCount(0);
  await page.locator("#closePackageHistory").click();

  await choosePackageStatus(page, lessonId, "Проведено");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons.find(item => item.id === lessonId).status).toBe("Проведено");
  expect(saved.students[0].packages[0].transferEvents).toHaveLength(1);
  await page.locator("#showPackageHistory").click();
  await expect(page.locator('[data-activate-package="pw-expiry-next-package"]')).toBeVisible();
});


test("40-дневный срок корректно проходит через границу декабря и января", async ({ page }) => {
  const firstDate = "25.12.2026";
  const saved = await createDurationPackage(page, firstDate, 40);
  const expected = "02.02.2027";
  const pkg = saved.students[0].packages[0];
  expect(pkg.durationDays).toBe(40);
  expect(pkg.baseEndDate).toBe(expected);
  expect(pkg.endDate).toBe(expected);
});

test("40-дневный срок корректно учитывает 29 февраля високосного года", async ({ page }) => {
  const firstDate = "21.02.2028";
  const saved = await createDurationPackage(page, firstDate, 40);
  const expected = "31.03.2028";
  const pkg = saved.students[0].packages[0];
  expect(pkg.durationDays).toBe(40);
  expect(pkg.baseEndDate).toBe(expected);
  expect(pkg.endDate).toBe(expected);
});

test("при сроке в один день дата окончания совпадает с первым днём", async ({ page }) => {
  const firstDate = nextMonday();
  const saved = await createDurationPackage(page, firstDate, 1);
  const pkg = saved.students[0].packages[0];
  expect(pkg.durationDays).toBe(1);
  expect(pkg.baseEndDate).toBe(firstDate);
  expect(pkg.endDate).toBe(firstDate);
  expect(saved.lessons.filter(item => item.packageId === pkg.id)).toHaveLength(1);
});

test("если первый день срока попадает на отпуск, занятие пропускается, а срок продлевается", async ({ page }) => {
  const firstDate = nextMonday();
  const saved = await createDurationPackage(page, firstDate, 40, [{ from: firstDate, to: firstDate }]);
  const pkg = saved.students[0].packages[0];
  const baseEnd = parseDateValue(firstDate);
  baseEnd.setDate(baseEnd.getDate() + 39);
  const extendedEnd = new Date(baseEnd);
  extendedEnd.setDate(extendedEnd.getDate() + 1);
  expect(pkg.baseEndDate).toBe(localDate(baseEnd));
  expect(pkg.endDate).toBe(localDate(extendedEnd));
  const lessons = saved.lessons.filter(item => item.packageId === pkg.id);
  expect(lessons).toHaveLength(1);
  expect(lessons[0].date).not.toBe(firstDate);
});

test("изменение стандартного срока предлагается отдельно для каждого ожидающего абонемента", async ({ page }) => {
  const fixture = transferFixture({ size: 1, count: 1 });
  fixture.lessons[0].status = "Проведено";
  fixture.appSettings.packageDurationDays = 40;
  fixture.students[0].packages.push(
    { id: "pw-pending-duration-a", number: 2, size: 8, price: 8000, durationDays: 40, status: "Ожидает активации" },
    { id: "pw-pending-duration-b", number: 3, size: 8, price: 8000, durationDays: 35, status: "Ожидает активации" }
  );
  await openTransferStudent(page, fixture);
  await page.evaluate(async () => {
    const data = await import("/js/data.js?v=20261222-1");
    data.appSettings.packageDurationDays = 30;
    data.saveAppData();
  });
  await page.locator("#showPackageHistory").click();
  await expect(page.locator('[data-accept-duration-change="pw-pending-duration-a"]')).toBeVisible();
  await expect(page.locator('[data-accept-duration-change="pw-pending-duration-b"]')).toBeVisible();
  await page.locator('[data-accept-duration-change="pw-pending-duration-a"]').click();
  await expect(page.locator('[data-accept-duration-change="pw-pending-duration-a"]')).toHaveCount(0);
  await expect(page.locator('[data-accept-duration-change="pw-pending-duration-b"]')).toBeVisible();
  await page.locator('[data-reject-duration-change="pw-pending-duration-b"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const accepted = saved.students[0].packages.find(item => item.id === "pw-pending-duration-a");
  const rejected = saved.students[0].packages.find(item => item.id === "pw-pending-duration-b");
  expect(accepted.durationDays).toBe(30);
  expect(accepted.durationChangeDecisionFor).toBe(30);
  expect(rejected.durationDays).toBe(35);
  expect(rejected.durationChangeDecisionFor).toBe(30);
});

test("при отключённом ограничении срока не сгорают занятия просроченного абонемента", async ({ page }) => {
  const fixture = transferFixture({ size: 8, count: 4 });
  const endDate = offsetDate(-1);
  fixture.students[0].packages[0].baseEndDate = endDate;
  fixture.students[0].packages[0].endDate = endDate;
  fixture.appSettings.durationLimitEnabled = false;
  await openTransferStudent(page, fixture);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons.every(item => item.status === "Не отмечено")).toBe(true);
  await expect(page.locator("#durationLimitEnabled")).not.toBeChecked();
});

test("ожидающий абонемент хранит только оплату и размер, а активируется по очереди с новым расписанием", async ({ page }) => {
  const fixture = transferFixture({ size: 1, count: 1 });
  fixture.lessons[0].status = "Проведено";
  fixture.students[0].packages.push(
    { id: "pw-pending-package-2", number: 2, size: 8, price: 8000, paymentDate: offsetDate(0), status: "Ожидает активации" },
    { id: "pw-pending-package-3", number: 3, size: 12, price: 12000, paymentDate: offsetDate(0), status: "Ожидает активации" }
  );
  await openTransferStudent(page, fixture);

  await page.locator("#togglePackageBuilder").click();
  await expect(page.locator("#packageFirstDateField")).toBeHidden();
  await expect(page.locator("#packageDurationField")).toBeHidden();
  await expect(page.locator("#packageScheduleEditor")).toBeHidden();
  await expect(page.locator("#calculatePackageDates")).toBeHidden();
  await expect(page.locator("#saveNewPackage")).toBeEnabled();
  await page.locator("#newPackageSize").selectOption("8");
  await fillMaskedDate(page.locator("#packagePaymentDate"), offsetDate(0));
  await page.locator("#newPackagePrice").fill("9000");
  await page.locator("#saveNewPackage").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const newestPending = saved.students[0].packages.find(item => item.number === 4);
  expect(newestPending).toMatchObject({ status: "Ожидает активации", size: 8, price: 9000 });
  expect(newestPending.firstLessonDate).toBeUndefined();
  expect(newestPending.schedule).toBeUndefined();
  expect(saved.lessons.some(item => item.packageId === newestPending.id)).toBe(false);

  await page.locator("#showPackageHistory").click();
  await expect(page.locator('[data-activate-package="pw-pending-package-2"]')).toBeVisible();
  await expect(page.locator('[data-activate-package="pw-pending-package-3"]')).toHaveCount(0);
  await expect(page.locator('[data-activate-package="' + newestPending.id + '"]')).toHaveCount(0);
  await page.locator('[data-activate-package="pw-pending-package-2"]').click();

  await expect(page.locator("#packageBuilder")).toHaveClass(/open/);
  await expect(page.locator("#histFirstDate")).toBeVisible();
  await expect(page.locator("#packageScheduleEditor")).toBeVisible();
  await expect(page.locator("#newPackageSize")).toBeDisabled();
  const firstDate = nextDateForSchedule(offsetDate(0), fixture.students[0].schedule);
  await fillMaskedDate(page.locator("#histFirstDate"), firstDate);
  await page.locator("#newPackageDuration").fill("40");
  await page.locator("#calculatePackageDates").click();
  await page.locator("#saveNewPackage").click();

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages.find(item => item.id === "pw-pending-package-2").status).toBe("Активный");
  expect(saved.students[0].packages.find(item => item.id === "pw-pending-package-3").status).toBe("Ожидает активации");
  expect(saved.students[0].packages.find(item => item.id === newestPending.id).status).toBe("Ожидает активации");
  expect(saved.students[0].packages.find(item => item.number === 1).status).toBe("Завершён");
  expect(saved.lessons.filter(item => item.packageId === "pw-pending-package-2")).toHaveLength(8);
});
