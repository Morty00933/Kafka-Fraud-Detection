# Kafka Fraud Detection

Сервис читает поток операций из Redpanda и выделяет необычные сочетания суммы и страны. Сигнал модели означает повод для проверки. Сам по себе он не подтверждает мошенничество.

[Открыть монитор операций](https://morty00933.github.io/Morty00933/fraud-demo/) · [Код панели](services/detector/monitor/) · [Генератор примера](sample.py)

В браузере воспроизводятся 120 синтетических событий, которые я пропустил через детектор после прогрева. Сдвиньте порог, выберите «На проверку» и откройте операцию. Сравнение исходного решения с новым выполняется в браузере. В примере нет разметки фактического мошенничества, поэтому доля сигналов не измеряет точность.

## Монитор локального потока

После запуска Compose откройте [локальную панель](http://localhost:8080/monitor/). Она обновляет окно последних 120 событий детектора раз в две секунды. Во время обучения оценок нет. В таблице показаны локальный порядковый номер, страна, сумма в условных единицах и оценка. После перезапуска окно очищается. Это снимок решений модели до записи в PostgreSQL. Успешное сохранение сигнала проверяется через `/alerts`.

Панель и `GET /monitor-data` включены в учебном Compose с генератором. Вне Compose они доступны только при `ENABLE_DEMO_MONITOR=1`. Используйте изолированное окружение с синтетическими операциями. Не публикуйте порты демонстрационного стенда в интернете.

Для воспроизведения примера установите зависимости детектора и запустите `python sample.py` из корня проекта. Скрипт печатает массив в JSON. В опубликованном примере использованы Python 3.11 и scikit-learn 1.5.2. Команда `node --test tests/stream.test.cjs` проверяет обработку порога в браузере.

![Пример оценок транзакций и порога детектора](docs/overview.svg)

[Детектор](services/detector/model_iforest.py) · [Обработка событий](services/detector/app.py) · [Тесты](tests/test_detector.py)

При стандартных настройках Isolation Forest впервые обучается на 1 000 операциях. Затем модель обновляется каждые 2 000 событий по окну до 50 000 записей. Между обучениями среднее и стандартное отклонение суммы фиксированы. До первого обучения модель возвращает `cold_start`.

Для проверки без брокера установите numpy и scikit-learn из [зависимостей детектора](services/detector/requirements.txt) и выполните `python -m unittest discover -s tests -v`. Тесты проверяют сохранение ручного порога, стабильность оценки и отказ при некорректной сумме.

## Возможности

- **Генерация транзакций** (producer) в Kafka (`transactions.v1`).
- **Онлайн-детектор** (detector):
  - подписка на Kafka,
  - проверка транзакций через **Isolation Forest**,
  - сохранение алертов в Redis и Postgres,
  - отдача API (`/alerts`, `/health`).
- **Метрики Prometheus** на `:9000/metrics` (GC, latency, количество алертов).
- Поддержка дедупликации алертов в Redis (ключи `fraud:*`).

---

## Архитектура проекта

```text
Kafka-Fraud-Detection/
│── docker-compose.yml         # оркестрация сервисов
│── .env                       # переменные окружения
│── services/
│   ├── producer/              # генератор транзакций
│   │   ├── app.py
│   │   ├── requirements.txt
│   │   └── Dockerfile
│   └── detector/              # сервис-детектор
│       ├── app.py
│       ├── model_iforest.py   # Isolation Forest
│       ├── http_api.py        # FastAPI
│       ├── monitor/           # панель и анализ порога
│       ├── requirements.txt
│       └── Dockerfile
│── migrations/
│   └── 001_init.sql           # схема Postgres (fraud_alerts)
```

---

## Запуск

1. Клонируй репозиторий:

   ```bash
   git clone https://github.com/Morty00933/Kafka-Fraud-Detection.git
   cd Kafka-Fraud-Detection
   ```

2. Для локального примера достаточно настроек в `docker-compose.yml`. Чтобы отключить панель и выдачу последних операций, добавь в `.env` строку `ENABLE_DEMO_MONITOR=0`.

3. Подними все сервисы:

   ```bash
   docker compose up -d --build
   ```

4. Проверь состояние контейнеров:

   ```bash
   docker compose ps
   ```

---

## Проверка работы

### 1. Health-чек API

```bash
curl http://localhost:8080/health
# {"status":"ok"}
```

### 2. Последние алерты

```bash
curl "http://localhost:8080/alerts?limit=5"
```

Пример ответа:

```json
[
  {
    "tx_id": "tx_1539",
    "user_id": 4405,
    "amount": "1881.22",
    "location": "ES",
    "ts": "2025-09-13T07:46:41.314350Z",
    "score": -0.767,
    "reason": "iforest_score=-0.767; threshold=-0.657",
    "created_at": "2025-09-13T07:46:41.400Z"
  }
]
```

### 3. Ключи в Redis

```bash
docker compose exec redis redis-cli keys "fraud:*" | head -n 10
```

### 4. Счётчик алертов в Postgres

```bash
docker compose exec postgres \
  psql -U app -d fraud -c "SELECT count(*) FROM fraud_alerts;"
```

### 5. Метрики Prometheus

```bash
curl http://localhost:9000/metrics
```

---

## Используемые технологии

* **Python 3.11**: FastAPI, aiokafka, scikit-learn, psycopg2, redis-py
* **Kafka / Redpanda**: брокер сообщений
* **Postgres**: хранение истории алертов
* **Redis**: быстрый кеш и дедуп
* **Prometheus**: метрики мониторинга
* **Docker Compose**: оркестрация сервисов

---

## Дальнейшие улучшения

* Добавить обучение Isolation Forest на реальных данных (в демо используются синтетические транзакции).
* Настроить Grafana для дашбордов.
* Добавить алертинг (Slack/Webhook при превышении лимита аномалий).
* Поддержка нескольких моделей (Rule-based + ML).

---

## Автор

Проект собран как учебный пример **real-time fraud detection pipeline** на Kafka.
