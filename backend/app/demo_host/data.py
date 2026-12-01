from typing import Any

MOCK_CUSTOMERS: dict[str, dict[str, str]] = {
    "cust_101": {"id": "cust_101", "name": "Alice Mercer"},
    "cust_102": {"id": "cust_102", "name": "Bob Vance"},
    "cust_103": {"id": "cust_103", "name": "Dilnoza Karimova"},
    "cust_104": {"id": "cust_104", "name": "Timur Alimov"},
    "cust_105": {"id": "cust_105", "name": "Elena Petrova"},
}

MOCK_ORDERS: dict[str, list[dict[str, Any]]] = {
    "cust_101": [
        {
            "order_id": "ORD-1042",
            "status": "in_transit",
            "carrier": "DemoExpress Courier",
            "tracking_number": "DEX-88492014",
            "estimated_delivery_date": "2026-12-03",
            "items": [
                {"sku": "WH-PRO-1", "name": "DemoSound Pro Wireless Headphones", "qty": 1, "price": 149.00}
            ],
            "total": 149.00,
            "payment_method": "Visa •••• 4242",
            "order_date": "2026-11-26",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1050",
            "status": "processing",
            "carrier": None,
            "tracking_number": None,
            "estimated_delivery_date": "2026-12-05",
            "items": [
                {"sku": "AP-GEN2-1", "name": "Apple AirPods 2nd Gen", "qty": 1, "price": 119.00}
            ],
            "total": 119.00,
            "payment_method": "Uzcard •••• 8600",
            "order_date": "2026-11-30",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1047",
            "status": "ready_for_pickup",
            "pickup_point": "PVZ Tashkent Chilonzor #12 (Bunyodkor Ave 15)",
            "storage_deadline": "2026-12-05",
            "items": [
                {"sku": "AF-XIA-4L", "name": "Xiaomi Smart Air Fryer", "qty": 1, "price": 129.00}
            ],
            "total": 129.00,
            "payment_method": "Humo •••• 9860",
            "order_date": "2026-11-25",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1038",
            "status": "delivered",
            "items": [
                {"sku": "CHG-USB-2", "name": "FastCharge 65W USB-C Adapter", "qty": 1, "price": 39.00}
            ],
            "total": 39.00,
            "payment_method": "Visa •••• 4242",
            "order_date": "2026-11-20",
            "delivered_date": "2026-11-24",
        },
        {
            "order_id": "ORD-1031",
            "status": "partially_delivered",
            "carrier": "DemoExpress Courier",
            "tracking_number": "DEX-88310492",
            "estimated_delivery_date": "2026-12-04",
            "items": [
                {
                    "sku": "KT-MID-17",
                    "name": "Midea MK-17S30A Electric Kettle",
                    "qty": 1,
                    "price": 45.00,
                    "item_status": "delivered",
                },
                {
                    "sku": "VAC-SAM-18",
                    "name": "Samsung VC18M21D0VG Vacuum",
                    "qty": 1,
                    "price": 169.00,
                    "item_status": "in_transit",
                },
            ],
            "total": 214.00,
            "payment_method": "Mastercard •••• 5100",
            "order_date": "2026-11-24",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1019",
            "status": "cancelled",
            "refund_status": "refunded",
            "refund_date": "2026-11-12",
            "items": [
                {"sku": "SW-ULT-2", "name": "SmartWatch Ultra 2", "qty": 1, "price": 249.00}
            ],
            "total": 249.00,
            "payment_method": "Visa •••• 4242",
            "order_date": "2026-11-09",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1004",
            "status": "delivered",
            "items": [
                {"sku": "IP16-128-BLK", "name": "iPhone 16 128GB", "qty": 1, "price": 899.00}
            ],
            "total": 899.00,
            "payment_method": "Installment 0% (12 months)",
            "order_date": "2026-09-12",
            "delivered_date": "2026-09-16",
        },
    ],
    "cust_102": [
        {
            "order_id": "ORD-2001",
            "status": "delivered",
            "items": [
                {"sku": "SW-ULT-2", "name": "SmartWatch Ultra 2", "qty": 1, "price": 249.00}
            ],
            "total": 249.00,
            "payment_method": "Mastercard •••• 7781",
            "order_date": "2026-11-21",
            "delivered_date": "2026-11-25",
        },
        {
            "order_id": "ORD-2014",
            "status": "in_transit",
            "carrier": "SpeedPost UZ",
            "tracking_number": "SPZ-44109823",
            "estimated_delivery_date": "2026-12-04",
            "items": [
                {"sku": "RV-X10-PRO", "name": "Robot Vacuum X10", "qty": 1, "price": 349.00}
            ],
            "total": 349.00,
            "payment_method": "Humo •••• 3319",
            "order_date": "2026-11-27",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-2011",
            "status": "ready_for_pickup",
            "pickup_point": "PVZ Tashkent Yunusabad #04 (Amir Temur St 108)",
            "storage_deadline": "2026-12-04",
            "items": [
                {"sku": "AP-GEN2-1", "name": "Apple AirPods 2nd Gen", "qty": 1, "price": 119.00},
                {"sku": "CHG-USB-2", "name": "FastCharge 65W USB-C Adapter", "qty": 1, "price": 39.00},
            ],
            "total": 158.00,
            "payment_method": "Uzcard •••• 1120",
            "order_date": "2026-11-24",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-2009",
            "status": "processing",
            "carrier": None,
            "tracking_number": None,
            "estimated_delivery_date": "2026-12-06",
            "items": [
                {"sku": "KT-MID-17", "name": "Midea MK-17S30A Electric Kettle", "qty": 1, "price": 45.00}
            ],
            "total": 45.00,
            "payment_method": "Cash on delivery",
            "order_date": "2026-12-01",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-2008",
            "status": "delivered",
            "items": [
                {"sku": "VAC-SAM-18", "name": "Samsung VC18M21D0VG Vacuum", "qty": 1, "price": 169.00}
            ],
            "total": 169.00,
            "payment_method": "Mastercard •••• 7781",
            "order_date": "2026-09-28",
            "delivered_date": "2026-10-02",
        },
        {
            "order_id": "ORD-2003",
            "status": "cancelled",
            "refund_status": "refunded",
            "refund_date": "2026-10-20",
            "items": [
                {"sku": "AF-XIA-4L", "name": "Xiaomi Smart Air Fryer", "qty": 1, "price": 129.00}
            ],
            "total": 129.00,
            "payment_method": "Humo •••• 3319",
            "order_date": "2026-10-18",
            "delivered_date": None,
        },
    ],
    "cust_103": [
        {
            "order_id": "ORD-3012",
            "status": "in_transit",
            "carrier": "DemoExpress Courier",
            "tracking_number": "DEX-88512901",
            "estimated_delivery_date": "2026-12-03",
            "items": [
                {"sku": "AF-XIA-4L", "name": "Xiaomi Smart Air Fryer", "qty": 1, "price": 129.00}
            ],
            "total": 129.00,
            "payment_method": "Uzcard •••• 5502",
            "order_date": "2026-11-27",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-3004",
            "status": "delivered",
            "items": [
                {"sku": "KT-MID-17", "name": "Midea MK-17S30A Electric Kettle", "qty": 1, "price": 45.00}
            ],
            "total": 45.00,
            "payment_method": "Humo •••• 5502",
            "order_date": "2026-11-12",
            "delivered_date": "2026-11-15",
        },
    ],
    "cust_104": [
        {
            "order_id": "ORD-4021",
            "status": "delivered",
            "items": [
                {"sku": "IP16-128-BLK", "name": "iPhone 16 128GB", "qty": 1, "price": 899.00}
            ],
            "total": 899.00,
            "payment_method": "Visa •••• 9912",
            "order_date": "2026-11-20",
            "delivered_date": "2026-11-23",
        },
        {
            "order_id": "ORD-4015",
            "status": "cancelled",
            "refund_status": "refunded",
            "refund_date": "2026-11-07",
            "items": [
                {"sku": "DC-PLUS-YR", "name": "DemoCare+ Annual Protection", "qty": 1, "price": 49.00}
            ],
            "total": 49.00,
            "payment_method": "Visa •••• 9912",
            "order_date": "2026-11-05",
            "delivered_date": None,
        },
    ],
    "cust_105": [
        {
            "order_id": "ORD-5009",
            "status": "delayed",
            "carrier": "SpeedPost UZ",
            "tracking_number": "SPZ-44001928",
            "estimated_delivery_date": "2026-12-05",
            "items": [
                {"sku": "VAC-SAM-18", "name": "Samsung VC18M21D0VG Vacuum", "qty": 1, "price": 169.00},
                {"sku": "CHG-USB-2", "name": "FastCharge 65W USB-C Adapter", "qty": 1, "price": 39.00},
            ],
            "total": 208.00,
            "payment_method": "Mastercard •••• 2201",
            "order_date": "2026-11-22",
            "delivered_date": None,
        },
    ],
}

MOCK_BANK_CUSTOMERS: dict[str, dict[str, str]] = {
    "bank_cust_1": {"id": "bank_cust_1", "name": "Азиз Рахимов"},
    "bank_cust_2": {"id": "bank_cust_2", "name": "Нигора Усманова"},
}

MOCK_BANK_ACCOUNTS: dict[str, dict[str, Any]] = {
    "bank_cust_1": {
        "customer_id": "bank_cust_1",
        "customer_name": "Азиз Рахимов",
        "cards": [
            {
                "card_id": "CARD-901",
                "type": "Humo Classic",
                "masked_pan": "9860 •••• •••• 4412",
                "currency": "UZS",
                "balance": 4_850_000,
                "status": "active",
                "daily_limit_uzs": 50_000_000,
            },
            {
                "card_id": "CARD-902",
                "type": "Visa Platinum",
                "masked_pan": "4278 •••• •••• 8809",
                "currency": "USD",
                "balance": 1_240.50,
                "status": "active",
                "cashback_categories": ["АЗС", "Супермаркеты", "Кафе"],
            },
        ],
        "deposits": [
            {
                "deposit_id": "DEP-301",
                "name": "Максимум Онлайн",
                "rate_percent": 22.0,
                "balance_uzs": 15_000_000,
                "maturity_date": "2027-08-15",
            }
        ],
        "recent_transactions": [
            {"tx_id": "TX-7781", "date": "2026-12-01", "merchant": "Korzinka.uz", "amount": -385_000, "currency": "UZS", "status": "completed"},
            {"tx_id": "TX-7774", "date": "2026-11-29", "merchant": "P2P Transfer to 8600••1920", "amount": -1_200_000, "currency": "UZS", "status": "completed"},
            {"tx_id": "TX-7760", "date": "2026-11-28", "merchant": "Booking.com", "amount": -145.00, "currency": "USD", "status": "pending_hold"},
        ],
    },
    "bank_cust_2": {
        "customer_id": "bank_cust_2",
        "customer_name": "Нигора Усманова",
        "cards": [
            {
                "card_id": "CARD-950",
                "type": "Uzcard Duo",
                "masked_pan": "8600 •••• •••• 1034",
                "currency": "UZS",
                "balance": 2_190_000,
                "status": "active",
                "daily_limit_uzs": 25_000_000,
            },
            {
                "card_id": "CARD-955",
                "type": "Visa Classic",
                "masked_pan": "4187 •••• •••• 5521",
                "currency": "USD",
                "balance": 85.00,
                "status": "frozen_by_client",
            },
        ],
        "deposits": [],
        "recent_transactions": [
            {"tx_id": "TX-8102", "date": "2026-11-30", "merchant": "Yandex Go", "amount": -42_000, "currency": "UZS", "status": "completed"},
            {"tx_id": "TX-8099", "date": "2026-11-27", "merchant": "Cashback Payout", "amount": 115_000, "currency": "UZS", "status": "completed"},
        ],
    },
}

MOCK_CLINIC_CUSTOMERS: dict[str, dict[str, str]] = {
    "clinic_cust_1": {"id": "clinic_cust_1", "name": "Камола Саидова"},
    "clinic_cust_2": {"id": "clinic_cust_2", "name": "Рустам Ибрагимов"},
}

MOCK_CLINIC_APPOINTMENTS: dict[str, dict[str, Any]] = {
    "clinic_cust_1": {
        "customer_id": "clinic_cust_1",
        "patient_name": "Камола Саидова",
        "upcoming_appointments": [
            {
                "appointment_id": "APT-501",
                "date": "2026-12-03",
                "time": "10:30",
                "specialty": "Кардиолог",
                "doctor": "д-р Алишер Каримов",
                "branch": "Филиал «Центральный» (ул. Тараса Шевченко, 28)",
                "status": "confirmed",
                "payment": "Оплачено (220 000 сум)",
            },
            {
                "appointment_id": "APT-509",
                "date": "2026-12-06",
                "time": "09:00",
                "specialty": "УЗИ брюшной полости",
                "doctor": "д-р Лола Юсупова",
                "branch": "Филиал «Центральный» (ул. Тараса Шевченко, 28)",
                "status": "confirmed",
                "preparation_note": "Строго натощак (6–8 часов без еды и воды)",
            },
        ],
        "lab_results": [
            {
                "lab_id": "LAB-9901",
                "test_name": "Общий анализ крови + Ферритин",
                "collected_date": "2026-11-30",
                "status": "ready",
                "available_in_portal": True,
            },
            {
                "lab_id": "LAB-9904",
                "test_name": "Гормональная панель (ТТГ, Т4 свободный)",
                "collected_date": "2026-12-01",
                "status": "in_progress",
                "expected_ready": "2026-12-02 14:00",
            },
        ],
    },
    "clinic_cust_2": {
        "customer_id": "clinic_cust_2",
        "patient_name": "Рустам Ибрагимов",
        "upcoming_appointments": [
            {
                "appointment_id": "APT-612",
                "date": "2026-12-04",
                "time": "15:00",
                "specialty": "Терапевт (по полису ДМС Gross Insurance)",
                "doctor": "д-р Тимур Назаров",
                "branch": "Филиал «Юнусабад» (пр-т Амира Темура, 95)",
                "status": "confirmed",
            }
        ],
        "lab_results": [
            {
                "lab_id": "LAB-9840",
                "test_name": "Липидный профиль и глюкоза",
                "collected_date": "2026-11-28",
                "status": "ready",
                "available_in_portal": True,
            }
        ],
    },
}
