import { test, expect } from "@playwright/test";

function localDate(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function choosePackageStatus(page, lessonId, value) {
  const picker = page.locator('[data-package-status="' + lessonId + '"]').locator("xpath=..");
  await picker.locator("[data-package-status-trigger]").click();
  await picker.locator('[data-package-status-choice="' + value + '"]').click();
}

function nextMonday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  do { date.setDate(date.getDate() + 1); } while (date.getDay() !== 1);
  return localDate(date);
}

function mondayOfCurrentWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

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

test("занятие во время отпуска предупреждается и подсвечивается в обоих режимах", async ({ page }) => {
  const monday = mondayOfCurrentWeek();
  const lessonDate = localDate(monday);
  const fixture = {
    version: 1,
    students: [{
      id: "pw-student",
      name: "Тестовый ученик",
      emoji: "🧪",
      status: "Активный",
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
    vacations: [{ from: lessonDate, to: lessonDate }],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);

  let warningText = "";
  page.on("dialog", async dialog => {
    if (dialog.type() === "confirm") {
      warningText = dialog.message();
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });

  await page.goto("/");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons).toHaveLength(1);
  expect(saved.lessons[0]).toMatchObject({
    studentId: "pw-student",
    date: lessonDate,
    originalDate: lessonDate,
    status: "Не отмечено"
  });
  await expect.poll(() => warningText).toContain("отпуск преподавателя");
  await expect(page.locator("#lessonModal")).toHaveClass(/open/);
  await expect(page.locator("#lessonModalTitle")).toHaveText("Тестовый ученик");

  await page.getByRole("button", { name: "Закрыть" }).click();
  await expect(page.locator("#boardView .lesson-card.vacation-conflict")).toHaveCount(1);

  await page.getByRole("button", { name: "Календарь" }).click();
  await expect(page.locator("#calendarView .calendar-event.vacation-conflict")).toHaveCount(1);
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
  const futureTransferDate = offsetDate(1);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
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
      if (message.includes("начала паузы")) await dialog.accept(pauseStart);
      else if (message.includes("окончания паузы")) await dialog.accept(pauseEnd);
      else if (message.includes("первого занятия после паузы")) await dialog.accept(firstLessonAfterPause);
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

  await page.locator("#studentScheduleEditor .student-schedule-row").nth(1).locator("[data-schedule-day-trigger]").click();
  await page.locator("#studentScheduleEditor .student-schedule-row").nth(1).locator("[data-schedule-day-choice][data-day=\"Пт\"]").click();
  await page.locator("#saveStudentSchedule").click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  student = saved.students.find(item => item.id === "pw-pause");
  expect(student.scheduleVersions[0].schedule).toEqual(schedule);
  expect(student.scheduleVersions.at(-1).from).toBe(today);
  expect(student.scheduleVersions.at(-1).schedule.map(item => item.day)).toEqual(["Пн", "Пт"]);
  expect(student.scheduleRestorePending).toBe(false);

  await choosePackageStatus(page, "pw-pause-lesson", "Перенести на");
  const preview = page.locator('[data-transfer-preview="pw-pause-lesson"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();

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
  const targetDay = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(targetDate + "T00:00:00").getDay()];
  const firstSchedule = [
    { day: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(lessonDate + "T00:00:00").getDay()], start: "11:00", end: "12:00" }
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
  expect(dialogMessage).toContain("нет подходящей свободной даты");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const lesson = saved.lessons.find(item => item.id === "pw-transfer-lesson");
  expect(lesson.date).toBe(lessonDate);
  expect(lesson.start).toBe("11:00");
  expect(lesson.end).toBe("12:00");
  expect(lesson.status).toBe("Не отмечено");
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


test("изменение статуса занятия в абонементе синхронизируется с расписанием и остатком", async ({ page }) => {
  const today = offsetDate(0);
  const mondayOffset = -((new Date(today + "T00:00:00").getDay() + 6) % 7);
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
      scheduleStartDate: "2030-01-01",
      historyStartDate: "2030-01-01",
      scheduleVersions: [{ from: "2030-01-01", schedule: [{ day: "Пн", start: "11:00", end: "12:00" }] }],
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

  await page.locator("#histFirstDate").fill("2025-01-06");
  await page.locator("#histLastDate").fill("2025-02-01");
  await page.locator("#histSize").fill("8");
  await page.locator("#histPrice").fill("8000");
  await page.locator("#histCompleted").fill("4");

  await page.locator("#histAddBurnDate").click();
  await page.locator("#histBurnedDates [data-hist-new-burn]").fill("2025-01-10");
  await page.locator("#histAddTransferDate").click();
  await page.locator("#histTransferDates [data-hist-new-original]").fill("2025-01-13");
  await page.locator("#histTransferDates [data-hist-new-actual]").fill("2025-01-15");
  await page.locator("#saveHistoricalPackage").click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let student = saved.students[0];
  let pkg = student.packages[0];
  expect(pkg.status).toBe("Исторический");
  expect(pkg.historical).toBe(true);
  expect(pkg.firstLessonDate).toBe("2025-01-06");
  expect(pkg.endDate).toBe("2025-02-01");
  expect(pkg.price).toBe(8000);
  expect(pkg.completedCount).toBe(4);
  expect(pkg.burnedDates).toEqual(["2025-01-10"]);
  expect(pkg.transferRecords).toEqual([{ originalDate: "2025-01-13", actualDate: "2025-01-15" }]);
  expect(pkg.transferredCount).toBeNull();
  expect(pkg.remainingLessons).toHaveLength(3);
  expect(saved.lessons).toHaveLength(0);

  await page.locator("#showPackageHistory").click();
  await page.locator("#packageHistoryList summary").click();
  await expect(page.locator("#packageHistoryList .historical-remaining-row")).toHaveCount(3);

  const remainingStatus = page.locator("#packageHistoryList [data-hist-remaining-status]").first();
  await remainingStatus.selectOption("Перенести на");
  await page.locator("#packageHistoryList summary").click();
  const transferFields = page.locator("#packageHistoryList .historical-remaining-row").first();
  await transferFields.locator("[data-hist-remaining-date]").fill("2025-02-03");
  await transferFields.locator("[data-hist-remaining-start]").fill("13:00");
  await transferFields.locator("[data-hist-remaining-end]").fill("14:00");
  await transferFields.getByRole("button", { name: "Сохранить" }).click();

  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.remainingLessons[0]).toMatchObject({ status: "Перенести на", date: "2025-02-03", start: "13:00", end: "14:00" });
  expect(pkg.remainingLessons).toHaveLength(3);

  await page.locator("#packageHistoryList summary").click();
  await page.locator("#packageHistoryList [data-hist-remaining-status]").first().selectOption("Проведено");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  pkg = saved.students[0].packages[0];
  expect(pkg.remainingLessons[0].status).toBe("Проведено");

  await page.locator("#packageHistoryList summary").click();
  await page.locator("#packageHistoryList [data-hist-burn-date]").fill("2025-01-11");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students[0].packages[0].burnedDates).toEqual(["2025-01-11"]);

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
  expect(pkg.transferRecords).toEqual([{ originalDate: "2025-01-13", actualDate: "2025-01-15" }]);
  expect(pkg.burnedDates).toEqual([]);
  expect(pkg.remainingLessons).toHaveLength(4);
  expect(pkg.remainingLessons[0]).toMatchObject({ status: "Проведено", date: "2025-02-03", start: "13:00", end: "14:00" });
  expect(saved.lessons).toHaveLength(0);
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
        firstLessonDate: "2025-01-06",
        endDate: "2025-02-01",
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
      await dialog.accept(promptCount === 1 ? "2025-01-10" : "2025-01-12");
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
      scheduleStartDate: "2025-01-01",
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
  await page.locator("#histFirstDate").fill("2025-01-06");
  await page.locator("#histLastDate").fill("2025-02-01");
  await page.locator("#histSize").fill("8");
  await page.locator("#histPrice").fill("8000");
  await page.locator("#histCompleted").fill("8");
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
      scheduleVersions: [{ from: "2025-01-06", schedule: [{ day: "Пн", start: "не время", end: "12:00" }] }],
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
      date: "2025-01-06",
      end: "12:00",
      originalDate: "2025-01-06",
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
        transferRecords: [{ originalDate: "2025-01-06", actualDate: "не дата" }],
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
          { from: "2026-02-02", schedule: validSchedule },
          { from: "2026-01-05", schedule: validSchedule }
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
        date: "2026-02-02",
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
        { id: "same-lesson", studentId: baseStudent.id, date: "2026-02-02", start: "11:00", end: "12:00" },
        { id: "same-lesson", studentId: baseStudent.id, date: "2026-02-09", start: "11:00", end: "12:00" }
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


test("заполнение истории пропускает занятия внутри завершённой паузы", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-6);
  const pauseEnd = offsetDate(-3);
  const schedule = [
    { day: "Пн", start: "11:00", end: "12:00" },
    { day: "Чт", start: "11:00", end: "12:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-history-pause", name: "История паузы", status: "Активный",
      days: ["Пн", "Чт"], frequency: 2, packageSize: 8, schedule,
      scheduleStartDate: offsetDate(-30), historyStartDate: offsetDate(-30),
      scheduleVersions: [
        { from: offsetDate(-30), schedule },
        { from: today, schedule }
      ],
      pausePeriods: [{ from: pauseStart, to: pauseEnd }],
      packages: []
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwFixtureLoaded")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwFixtureLoaded", "1");
    }
  }, fixture);
  page.on("dialog", dialog => dialog.accept());
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-history-pause"]').click();
  await page.locator("#historyStartDate").fill(offsetDate(-10).split("-").reverse().join(".").replace(/\.(\d{4})$/, (_, year) => "." + year.slice(-2)));
  await page.locator("#generateStudentHistory").click();
  const lessons = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")).lessons);
  expect(lessons.length).toBeGreaterThan(0);
  expect(lessons.every(item => item.date < pauseStart || item.date > pauseEnd)).toBe(true);
});


test("история после паузы использует правильные версии расписания до и после неё", async ({ page }) => {
  const today = offsetDate(0);
  const pauseStart = offsetDate(-7);
  const pauseEnd = offsetDate(-4);
  const oldStart = offsetDate(-14);
  const resumedStart = offsetDate(-3);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(today + "T00:00:00").getDay()];
  const oldSchedule = [{ day, start: "10:00", end: "11:00" }];
  const resumedSchedule = [{ day, start: "15:00", end: "16:00" }];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-history-versioned-pause", name: "История версий после паузы",
      status: "Активный", days: [day], frequency: 1, packageSize: 8,
      schedule: resumedSchedule, scheduleStartDate: resumedStart, historyStartDate: oldStart,
      scheduleVersions: [
        { from: oldStart, schedule: oldSchedule },
        { from: pauseStart, schedule: [] },
        { from: resumedStart, schedule: resumedSchedule }
      ],
      pausePeriods: [{ from: pauseStart, to: pauseEnd }], packages: []
    }],
    lessons: [], vacations: [], workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"], packageOptions: [8, 12]
  };
  await page.addInitScript(data => {
    if (!localStorage.getItem("__pwVersionedHistoryFixture")) {
      localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
      localStorage.setItem("__pwVersionedHistoryFixture", "1");
    }
  }, fixture);
  page.on("dialog", dialog => dialog.accept());
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-history-versioned-pause"]').click();
  await page.locator("#historyStartDate").fill(oldStart.split("-").reverse().join(".").replace(/\.(\d{4})$/, (_, year) => "." + year.slice(-2)));
  await page.locator("#generateStudentHistory").click();
  const lessons = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")).lessons);
  const beforePause = lessons.filter(item => item.date < pauseStart);
  const afterPause = lessons.filter(item => item.date > pauseEnd);
  expect(beforePause.length).toBeGreaterThan(0);
  expect(afterPause.length).toBeGreaterThan(0);
  expect(beforePause.every(item => item.start === "10:00" && item.end === "11:00")).toBe(true);
  expect(afterPause.every(item => item.start === "15:00" && item.end === "16:00")).toBe(true);
  expect(lessons.every(item => item.date < pauseStart || item.date > pauseEnd)).toBe(true);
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
    date: "2026-02-02", start: "11:00", end: "12:00",
    originalDate: "2026-02-02", originalStart: "11:00", originalEnd: "12:00",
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
    { scheduleStartDate: "2026-02-30" },
    { historyStartDate: "вчера" },
    { pauseStartDate: "2026-13-01" }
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
        date: "2026-02-02",
        start: "13:00",
        end: "14:00",
        originalDate: "2026-02-02",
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
        { from: "2026-03-10", to: "2026-03-12" },
        { from: "2026-02-10", to: "2026-02-12" }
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
      await dialog.accept(today);
    } else if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(today);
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
      await dialog.accept(today);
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
  expect(student.schedule).toEqual([]);
  expect(student.scheduleRestorePending).toBe(false);
  expect(student.packages[0].pauseExtensionDays).toBe(0);
  expect(student.packages[0].endDate).toBe(baseEndDate);
});


test("восстановленное после паузы расписание может начать действовать с будущей даты", async ({ page }) => {
  const today = offsetDate(0);
  const firstLesson = offsetDate(5);
  const oldSchedule = [
    { day: "Пн", start: "10:00", end: "11:00" },
    { day: "Чт", start: "10:00", end: "11:00" }
  ];
  const fixture = {
    version: 1,
    students: [{
      id: "pw-pause-future-resume",
      name: "Будущее начало после паузы",
      status: "Активный",
      days: ["Пн", "Чт"],
      frequency: 2,
      packageSize: 8,
      schedule: oldSchedule,
      scheduleStartDate: offsetDate(-30),
      historyStartDate: offsetDate(-30),
      scheduleVersions: [{ from: offsetDate(-30), schedule: oldSchedule }]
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
      await dialog.accept(today);
    } else if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(today);
    } else if (dialog.type() === "prompt" && dialog.message().includes("первого занятия после паузы")) {
      await dialog.accept(firstLesson);
    } else if (dialog.type() === "confirm") {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-future-resume"]').click();
  await page.locator("#studentStatus").selectOption("На паузе");
  await page.locator("#studentStatus").selectOption("Активный");
  await expect(page.locator("#scheduleStartDate")).toHaveValue(firstLesson.split("-").reverse().join(".").replace(/\.(\d{4})$/, (_, year) => "." + year.slice(-2)));
  await page.locator("#saveStudentSchedule").click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-pause-future-resume");
  expect(student.scheduleVersions).toEqual([
    { from: offsetDate(-30), schedule: oldSchedule },
    { from: today, schedule: [] },
    { from: firstLesson, schedule: oldSchedule }
  ]);
  expect(student.scheduleStartDate).toBe(firstLesson);
  expect(student.schedule).toEqual(oldSchedule);
  expect(student.scheduleRestorePending).toBe(false);
  expect(student.pauseScheduleSnapshot).toEqual([]);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Не удалось загрузить сохранённые данные" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-pause-future-resume"]').click();
  await expect(page.locator("#studentScheduleEditor .student-schedule-row")).toHaveCount(2);
  await expect(page.locator("#scheduleStartDate")).toHaveValue(firstLesson.split("-").reverse().join(".").replace(/\.(\d{4})$/, (_, year) => "." + year.slice(-2)));

  const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const reloadedStudent = reloaded.students.find(item => item.id === "pw-pause-future-resume");
  expect(reloadedStudent.scheduleVersions).toEqual([
    { from: offsetDate(-30), schedule: oldSchedule },
    { from: today, schedule: [] },
    { from: firstLesson, schedule: oldSchedule }
  ]);
  expect(reloadedStudent.schedule).toEqual(oldSchedule);
  expect(reloadedStudent.scheduleRestorePending).toBe(false);
  expect(reloadedStudent.pauseScheduleSnapshot).toEqual([]);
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
      await dialog.accept(today);
    } else if (dialog.type() === "prompt" && dialog.message().includes("окончания паузы")) {
      await dialog.accept(today);
    } else if (dialog.type() === "prompt" && dialog.message().includes("первого занятия после паузы")) {
      await dialog.accept(today);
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
  const firstTransferDate = offsetDate(2);
  const secondTransferDate = offsetDate(4);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(originalDate + "T00:00:00").getDay()];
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

  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Перенести на");
  let preview = page.locator('[data-transfer-preview="pw-repeat-transfer-lesson"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();

  const secondMovedDate = new Date(originalDate + "T00:00:00");
  secondMovedDate.setDate(secondMovedDate.getDate() + 14);
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Запланировано");
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Перенести на");
  preview = page.locator('[data-transfer-preview="pw-repeat-transfer-lesson"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  let lesson = saved.lessons.find(item => item.id === "pw-repeat-transfer-lesson");
  expect(lesson).toMatchObject({
    date: localDate(secondMovedDate),
    start: "11:00",
    end: "12:00",
    originalDate,
    originalStart: "11:00",
    originalEnd: "12:00",
    status: "Перенесено"
  });

  await page.reload();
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

  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-repeat-transfer"]').click();
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Проведено");
  const row = page.locator('[data-package-row="pw-repeat-transfer-lesson"]');
  const actualDateText = new Date(localDate(secondMovedDate) + "T00:00:00").toLocaleDateString("ru-RU");
  await expect(row).toContainText(actualDateText);
  await expect(row).not.toContainText("→");
  await choosePackageStatus(page, "pw-repeat-transfer-lesson", "Сгорело");
  await expect(row).toContainText(actualDateText);
  await expect(row).not.toContainText("→");

});


test("перенос из карточки абонемента блокируется при пересечении с другим разовым занятием", async ({ page }) => {
  const lessonDate = offsetDate(-1);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(lessonDate + "T00:00:00").getDay()];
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
  await choosePackageStatus(page, "pw-overlap-moving", "Перенести на");
  const preview = page.locator('[data-transfer-preview="pw-overlap-moving"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moving = saved.lessons.find(item => item.id === "pw-overlap-moving");
  expect(moving).toMatchObject({
    date: offsetDate(13),
    start: "11:00",
    end: "12:00",
    status: "Перенесено"
  });
});


test("расчёт нового абонемента блокируется при пересечении с регулярным расписанием другого ученика", async ({ page }) => {
  const firstDate = nextMonday();
  const fixture = {
    version: 1,
    students: [
      {
        id: "pw-package-owner",
        name: "Ученик нового абонемента",
        status: "Активный",
        days: ["Пн", "Чт"],
        frequency: 2,
        packageSize: 8,
        schedule: [
          { day: "Пн", start: "10:00", end: "11:00" },
          { day: "Чт", start: "10:00", end: "11:00" }
        ],
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{
          from: offsetDate(-30),
          schedule: [
            { day: "Пн", start: "10:00", end: "11:00" },
            { day: "Чт", start: "10:00", end: "11:00" }
          ]
        }],
        packages: []
      },
      {
        id: "pw-package-other",
        name: "Другой ученик",
        status: "Активный",
        days: ["Пн"],
        frequency: 1,
        packageSize: 8,
        schedule: [{ day: "Пн", start: "13:00", end: "14:00" }],
        scheduleStartDate: offsetDate(-30),
        scheduleVersions: [{
          from: offsetDate(-30),
          schedule: [{ day: "Пн", start: "13:00", end: "14:00" }]
        }],
        packages: []
      }
    ],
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
  page.on("dialog", async dialog => {
    if (dialog.type() === "confirm") {
      await dialog.accept();
      return;
    }
    alertText = dialog.message();
    await dialog.accept();
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-package-owner"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(firstDate);
  await page.locator("#histLastDate").fill(offsetDate(60));
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("13:00");
  await page.locator("#packageScheduleEditor [data-package-end]").nth(0).fill("14:00");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(1).fill("13:00");
  await page.locator("#packageScheduleEditor [data-package-end]").nth(1).fill("14:00");
  await page.locator("#calculatePackageDates").click();

  expect(alertText).toContain("регулярным расписанием");
  await expect(page.locator("#saveNewPackage")).toBeDisabled();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.find(item => item.id === "pw-package-owner").packages).toHaveLength(0);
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

  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator('[data-student-id="pw-negative-package-price"]').click();
  await page.locator("#togglePackageBuilder").click();
  await page.locator("#histFirstDate").fill(firstDate);
  await page.locator("#histLastDate").fill(offsetDate(60));
  await page.locator("#calculatePackageDates").click();
  await page.locator("#newPackagePrice").fill("-1");
  await page.locator("#saveNewPackage").click();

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
  await page.locator("#histFirstDate").fill(firstDate);
  await page.locator("#histLastDate").fill(offsetDate(60));
  await page.locator("#calculatePackageDates").click();
  await page.locator("#saveNewPackage").click();

  expect(messages[0]).toContain("Не удалось сохранить изменения");
  expect(messages.some(message => message.includes("Абонемент сохранён"))).toBe(false);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const student = saved.students.find(item => item.id === "pw-package-save-failure");
  expect(student.packages).toHaveLength(0);
});


test("настройки откатываются, если браузер не сохраняет рабочие дни, отпуск и варианты абонементов", async ({ page }) => {
  const messages = [];
  page.on("dialog", async dialog => {
    messages.push(dialog.message());
    await dialog.accept();
  });

  await page.goto("/");
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("teacherCabinetDataV1"));
    saved.packageOptions = [8, 12, 16];
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(saved));
  });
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
  await page.locator("#vacFrom").fill(from);
  await page.locator("#vacTo").fill(to);
  await page.locator("#addVacation").click();
  await expect(page.locator("#vacFrom")).toHaveValue(from);
  await expect(page.locator("#vacTo")).toHaveValue(to);
  await expect(page.locator("#vacationList")).not.toContainText(new Date(from + "T00:00:00").toLocaleDateString("ru-RU"));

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
  const targetDate = offsetDate(2);
  const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][new Date(lessonDate + "T00:00:00").getDay()];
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
  await choosePackageStatus(page, "pw-lesson-save-rollback-item", "Перенести на");
  const preview = page.locator('[data-transfer-preview="pw-lesson-save-rollback-item"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();
  await expect(status).toHaveValue("Запланировано");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.lessons[0]).toMatchObject({ date: lessonDate, start: "11:00", end: "12:00", status: "Не отмечено" });
  expect(messages.filter(message => message.includes("Не удалось сохранить изменения"))).toHaveLength(2);
});


test("создание ученика не закрывает форму и не добавляет запись при ошибке сохранения", async ({ page }) => {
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
  await page.locator('[data-page="students"]').click();
  await page.locator("#addStudentButton").click();
  await page.locator("#newStudentName").fill("Тест сохранения");
  await page.locator('#newStudentDays input[value="Пн"]').check();
  await page.locator('#newStudentDays input[value="Чт"]').check();
  for (const row of await page.locator("#newStudentScheduleTimes .new-student-time-row").all()) {
    await row.locator("[data-new-start]").fill("11:00");
    await row.locator("[data-new-end]").fill("12:00");
  }
  await page.getByRole("button", { name: "Создать ученика" }).click();
  await expect(page.locator("#studentModal")).toHaveClass(/open/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  expect(saved.students.map(student => student.id)).toEqual(["valeria"]);
  expect(messages.some(message => message.includes("Не удалось сохранить изменения"))).toBe(true);
});


test("новый абонемент предупреждает о смене расписания и сохраняет новую версию с даты первого занятия", async ({ page }) => {
  const firstDate = offsetDate(1);
  const secondDate = offsetDate(4);
  const dayLabels = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const firstDay = dayLabels[new Date(firstDate + "T00:00:00").getDay()];
  const secondDay = dayLabels[new Date(secondDate + "T00:00:00").getDay()];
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
  await page.locator("#histFirstDate").fill(firstDate);
  await page.locator("#histLastDate").fill(offsetDate(60));
  const dayFields = page.locator("#packageScheduleEditor [data-package-day]");
  await dayFields.nth(0).selectOption(firstDay);
  await dayFields.nth(1).selectOption(secondDay);
  await page.locator("#packageScheduleEditor [data-package-start]").nth(0).fill("12:00");
  await page.locator("#packageScheduleEditor [data-package-start]").nth(1).fill("12:00");
  await page.locator("#packageScheduleEditor [data-package-end]").nth(0).fill("13:00");
  await page.locator("#packageScheduleEditor [data-package-end]").nth(1).fill("13:00");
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
  expect(saved.lessons.filter(item => item.packageId === createdPackage.id).every(item => item.date >= firstDate)).toBe(true);
});


test("карточка ученика сохраняет функциональные элементы в обновлённой компактной компоновке", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ученики" }).click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  const layout = await page.evaluate(() => {
    const topButtons = [
      document.querySelector("#student-card .profile-right-top .add-package-button"),
      document.querySelector("#student-card .profile-right-top .student-back-button")
    ];
    const calendar = document.querySelector("#student-card .student-calendar-column > .panel");
    const history = document.querySelector("#student-card .student-calendar-column > .package-history-button");
    const dot = document.querySelector("#student-card .package-lesson-dot");
    return {
      actionButtonCount: topButtons.filter(Boolean).length,
      actionWidths: topButtons.map(button => Math.round(button.getBoundingClientRect().width)),
      calendarWidths: [calendar, history].map(element => Math.round(element.getBoundingClientRect().width)),
      dotWidth: dot ? Math.round(dot.getBoundingClientRect().width) : null,
      statusSelectPresent: !!document.querySelector("#studentStatus"),
      packageHistoryButtonPresent: !!document.querySelector("#showPackageHistory"),
      calendarMonthControls: document.querySelectorAll('#student-card [data-mini-month][data-mini-calendar="student"]').length
    };
  });

  expect(layout.actionButtonCount).toBe(2);
  expect(layout.actionWidths[0]).toBeGreaterThan(layout.actionWidths[1]);
  expect(Math.abs(layout.actionWidths[0] / layout.actionWidths[1] - 7 / 3)).toBeLessThan(0.15);
  expect(layout.calendarWidths.every(width => width === layout.calendarWidths[0])).toBe(true);
  expect(layout.dotWidth).toBe(44);
  expect(layout.statusSelectPresent).toBe(true);
  expect(layout.packageHistoryButtonPresent).toBe(true);
  expect(layout.calendarMonthControls).toBe(2);

  await page.locator("#showPackageHistory").click();
  await expect(page.locator("#packageHistoryModal")).toHaveClass(/open/);
  await page.locator("#closePackageHistory").click();
  await expect(page.locator("#packageHistoryModal")).not.toHaveClass(/open/);
});;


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


test("карточка ученика: подписи и поля выровнены, разделителей и обводок нет", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-page="students"]').click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  const result = await page.evaluate(() => {
    const root = document.querySelector("#student-card .profile-summary");
    const labels = [
      root.querySelector(".compact-field > span"),
      root.querySelector(".days-field > span"),
      root.querySelector(".profile-meta > span:nth-of-type(1)"),
      root.querySelector(".profile-meta > span:nth-of-type(2)"),
      root.querySelector(".profile-meta > span:nth-of-type(3)")
    ];
    const controls = [
      root.querySelector("#studentStatusTrigger"),
      root.querySelector("#studentDayOptions"),
      root.querySelector("#profilePackageTrigger"),
      root.querySelector(".price-input-wrap")
    ];
    return {
      labelSizes: labels.map(el => getComputedStyle(el).fontSize),
      labelFamilies: labels.map(el => getComputedStyle(el).fontFamily),
      labelWeights: labels.map(el => getComputedStyle(el).fontWeight),
      controlLefts: controls.map(el => Math.round(el.getBoundingClientRect().left)),
      controlWidths: controls.map(el => Math.round(el.getBoundingClientRect().width)),
      dividerBorders: [
        root.querySelector(".compact-field"),
        root.querySelector(".profile-meta")
      ].map(el => getComputedStyle(el).borderBottomWidth),
      selectBorder: getComputedStyle(root.querySelector("#studentStatus")).borderWidth,
      dayChipsWrap: getComputedStyle(root.querySelector("#studentDaysLabel")).flexWrap
    };
  });

  expect(new Set(result.labelSizes).size).toBe(1);
  expect(new Set(result.labelFamilies).size).toBe(1);
  expect(new Set(result.labelWeights).size).toBe(1);
  expect(new Set(result.controlLefts).size).toBe(1);
  expect(result.dividerBorders.every(value => value === "0px")).toBe(true);
  expect(result.selectBorder).toBe("0px");
  expect(result.dayChipsWrap).toBe("nowrap");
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
  await page.locator('[data-open-color-palette][aria-label="Изменить цвет варианта 8 занятий"]').click();
  await page.locator('[data-option-color-choice][data-color-group="packages"][data-color-name="8"][data-color-value="#F8DEC6"]').click();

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
  const cursor = new Date(firstDate + "T00:00:00");
  while (dates.length < 12) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    const slot = schedule.find(item => item.day === day);
    if (slot) dates.push({ date: localDate(cursor), start: slot.start, end: slot.end });
    cursor.setDate(cursor.getDate() + 1);
  }
  const end = new Date(firstDate + "T00:00:00");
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
  const cursor = new Date(firstDate + "T00:00:00");
  while (dates.length < 8) {
    const day = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][cursor.getDay()];
    const slot = schedule.find(item => item.day === day);
    if (slot) dates.push({ date: localDate(cursor), start: slot.start, end: slot.end });
    cursor.setDate(cursor.getDate() + 1);
  }
  const end = new Date(firstDate + "T00:00:00");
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
  }));
  expect(Math.abs(columnPositions.first - columnPositions.fourth)).toBeLessThan(2);
  expect(columnPositions.fifth).toBeGreaterThan(columnPositions.first);
  expect(Math.abs(columnPositions.fifth - columnPositions.eighth)).toBeLessThan(2);
  const statusTrigger = packageCard.locator('[data-package-row="pw-package-cascade-lesson-1"] [data-package-status-trigger]');
  await statusTrigger.click();
  await expect(packageCard.locator(".package-status-menu").first()).toBeVisible();
  await packageCard.locator('[data-package-row="pw-package-cascade-lesson-1"] [data-package-status-choice="Перенести на"]').click();
  const preview = page.locator('[data-transfer-preview="pw-package-cascade-lesson-1"]');
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Подтвердить" }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("teacherCabinetDataV1")));
  const moved = saved.lessons.filter(item => item.packageId === "pw-package-cascade-id").sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  const expectedDates = [...dates.slice(1).map(item => item.date)];
  const last = new Date(dates[7].date + "T00:00:00");
  last.setDate(last.getDate() + 1);
  while (!schedule.some(item => item.day === ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][last.getDay()])) last.setDate(last.getDate() + 1);
  expectedDates.push(localDate(last));
  expect(moved.map(item => item.date)).toEqual(expectedDates);
  expect(moved.every(item => item.status === "Перенесено")).toBe(true);
  expect(moved[0].originalDate).toBe(dates[0].date);
  const pkg = saved.students.find(item => item.id === "pw-package-cascade").packages[0];
  expect(pkg.endDate).toBe(endDate);
  expect(pkg.transferEvents).toHaveLength(1);
});


test("поля расписания ученика компактные, а даты автоматически форматируются как ДД.ММ.ГГ", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-page="students"]').click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#student-card")).toBeVisible();

  const timeField = page.locator("#studentScheduleEditor [data-schedule-start]").first();
  const scheduleDate = page.locator("#scheduleStartDate");
  await expect(timeField).toBeVisible();
  await expect(scheduleDate).toBeVisible();

  await scheduleDate.fill("091126");
  await expect(scheduleDate).toHaveValue("09.11.26");
  await page.locator("#historyStartDate").fill("101126");
  await expect(page.locator("#historyStartDate")).toHaveValue("10.11.26");

  const dimensions = await page.evaluate(() => ({
    timeWidth: document.querySelector("#studentScheduleEditor [data-schedule-start]").getBoundingClientRect().width,
    dateWidth: document.querySelector("#scheduleStartDate").getBoundingClientRect().width,
    actionWidths: [...document.querySelectorAll("#student-card .schedule-actions .btn")].map(el => el.getBoundingClientRect().width),
    actionBottoms: [...document.querySelectorAll("#student-card .schedule-actions .btn")].map(el => Math.round(el.getBoundingClientRect().bottom))
  }));
  expect(dimensions.timeWidth).toBeLessThanOrEqual(62);
  expect(dimensions.dateWidth).toBeLessThanOrEqual(96);
  expect(Math.abs(dimensions.actionBottoms[0] - dimensions.actionBottoms[1])).toBeLessThanOrEqual(1);

  await page.locator("#saveStudentSchedule").click();
  const saved = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("teacherCabinetDataV1"));
    const student = data.students[0];
    return { scheduleStartDate: student.scheduleStartDate, historyStartDate: student.historyStartDate };
  });
  expect(saved.historyStartDate).toBe("2026-11-10");
  expect(saved.scheduleStartDate).toBeTruthy();

  await page.reload();
  await page.locator('[data-page="students"]').click();
  await page.locator("#studentsAll [data-student-id]").first().click();
  await expect(page.locator("#scheduleStartDate")).toHaveValue(/^\d{2}\.\d{2}\.\d{2}$/);
  await expect(page.locator("#historyStartDate")).toHaveValue("10.11.26");
});
