import { test, expect } from "@playwright/test";

function localDate(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
    lessons: [{
      id: "pw-vacation-lesson",
      studentId: "pw-student",
      date: lessonDate,
      start: "11:00",
      end: "12:00",
      originalDate: lessonDate,
      originalStart: "11:00",
      originalEnd: "12:00",
      status: "Не отмечено"
    }],
    vacations: [{ from: lessonDate, to: lessonDate }],
    workdays: ["Пн", "Вт", "Ср", "Чт", "Пт"],
    packageOptions: [8, 12]
  };

  await page.addInitScript(data => {
    localStorage.setItem("teacherCabinetDataV1", JSON.stringify(data));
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
  await expect.poll(() => warningText).toContain("отпуск преподавателя");
  await expect(page.locator("#lessonModal")).toHaveClass(/open/);
  await expect(page.locator("#lessonModalTitle")).toHaveText("Тестовый ученик");

  await page.getByRole("button", { name: "Закрыть" }).click();
  await expect(page.locator("#boardView .lesson-card.vacation-conflict")).toHaveCount(1);

  await page.getByRole("button", { name: "Календарь" }).click();
  await expect(page.locator("#calendarView .calendar-event.vacation-conflict")).toHaveCount(1);
});
