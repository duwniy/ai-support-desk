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
