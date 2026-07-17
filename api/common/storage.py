import os
import sys
import time
import logging
from azure.data.tables import TableServiceClient
from azure.core.exceptions import ResourceNotFoundError

def get_table_service_client():
    conn_str = os.environ.get("TABLE_CONNECTION_STRING", "UseDevelopmentStorage=true")
    return TableServiceClient.from_connection_string(conn_str=conn_str)

def ensure_tables(table_service_client):
    try:
        table_service_client.create_table_if_not_exists(table_name="CampaignInfo")
        table_service_client.create_table_if_not_exists(table_name="SupportLogs")
    except Exception as e:
        logging.error(f"Error ensuring tables: {e}")

def get_campaign_info(table_service_client):
    campaign_client = table_service_client.get_table_client(table_name="CampaignInfo")
    try:
        entity = campaign_client.get_entity(partition_key="Global", row_key="Campaign1")
        return {
            "raised_amount": entity.get("TotalAmount", 0),
            "supporter_count": entity.get("SupporterCount", 0),
            "_entity": entity
        }
    except ResourceNotFoundError:
        return {
            "raised_amount": 0,
            "supporter_count": 0,
            "_entity": None
        }

def update_campaign_info(table_service_client, added_amount, added_supporters=1):
    campaign_client = table_service_client.get_table_client(table_name="CampaignInfo")
    info = get_campaign_info(table_service_client)
    entity = info["_entity"]
    
    new_amount = info["raised_amount"] + added_amount
    new_count = info["supporter_count"] + added_supporters

    if entity is not None:
        entity["TotalAmount"] = new_amount
        entity["SupporterCount"] = new_count
        campaign_client.update_entity(mode="replace", entity=entity)
    else:
        entity = {
            "PartitionKey": "Global",
            "RowKey": "Campaign1",
            "TotalAmount": new_amount,
            "SupporterCount": new_count
        }
        campaign_client.create_entity(entity=entity)
        
    return new_amount, new_count

def add_support_log(table_service_client, name, amount):
    logs_client = table_service_client.get_table_client(table_name="SupportLogs")
    # タイムスタンプを降順にするための細工
    reverse_ticks = str(sys.maxsize - int(time.time() * 1000000)).zfill(20)
    
    log_entity = {
        "PartitionKey": "Logs",
        "RowKey": reverse_ticks,
        "Name": name,
        "Amount": amount
    }
    logs_client.create_entity(entity=log_entity)

def add_support_logs_batch(table_service_client, logs_data):
    """複数件のログを一括で書き込む（シミュレーション用）"""
    logs_client = table_service_client.get_table_client(table_name="SupportLogs")
    for data in logs_data:
        # 重複を避けるため少しスリープ
        reverse_ticks = str(sys.maxsize - int(time.time() * 1000000)).zfill(20)
        time.sleep(0.001)
        log_entity = {
            "PartitionKey": "Logs",
            "RowKey": reverse_ticks,
            "Name": data["name"],
            "Amount": data["amount"]
        }
        logs_client.create_entity(entity=log_entity)

def get_recent_supports(table_service_client, limit=10):
    logs_client = table_service_client.get_table_client(table_name="SupportLogs")
    recent_supports = []
    try:
        entities = logs_client.query_entities(
            query_filter="PartitionKey eq 'Logs'"
        )
        count = 0
        for e in entities:
            recent_supports.append({
                "name": e.get("Name", "匿名希望"),
                "amount": e.get("Amount", 0),
                "date": e.get("Timestamp").isoformat() if e.get("Timestamp") else ""
            })
            count += 1
            if count >= limit:
                break
    except Exception as e:
        logging.error(f"Error reading logs: {e}")
    return recent_supports
