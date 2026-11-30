from typing import Any

MOCK_CUSTOMERS: dict[str, dict[str, str]] = {
    "cust_101": {"id": "cust_101", "name": "Alice Mercer"},
    "cust_102": {"id": "cust_102", "name": "Bob Vance"},
}

MOCK_ORDERS: dict[str, list[dict[str, Any]]] = {
    "cust_101": [
        {
            "order_id": "ORD-1042",
            "status": "in_transit",
            "items": [
                {"sku": "WH-PRO-1", "name": "DemoSound Pro Wireless Headphones", "qty": 1, "price": 149.00}
            ],
            "total": 149.00,
            "order_date": "2026-11-26",
            "delivered_date": None,
        },
        {
            "order_id": "ORD-1038",
            "status": "delivered",
            "items": [
                {"sku": "CHG-USB-2", "name": "FastCharge 65W USB-C Adapter", "qty": 1, "price": 39.00}
            ],
            "total": 39.00,
            "order_date": "2026-11-10",
            "delivered_date": "2026-11-14",
        },
    ],
    "cust_102": [
        {
            "order_id": "ORD-2001",
            "status": "delivered",
            "items": [
                {"sku": "SW-LITE-3", "name": "DemoWatch Lite Smartwatch", "qty": 1, "price": 199.00}
            ],
            "total": 199.00,
            "order_date": "2026-11-18",
            "delivered_date": "2026-11-21",
        },
    ],
}
