#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RAG查询示例脚本
"""

import os
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import OpenAIEmbeddings
from langchain.llms import OpenAI
from langchain.chains import RetrievalQA

# 初始化向量数据库
def init_vector_store():
    """初始化向量存储"""
    # 确保环境变量已设置
    if "OPENAI_API_KEY" not in os.environ:
        print("错误：请设置OPENAI_API_KEY环境变量")
        return None
    
    # 初始化嵌入模型
    embeddings = OpenAIEmbeddings()
    
    # 加载向量存储
    vectorstore = Chroma(
        collection_name="spatial_governance",
        embedding_function=embeddings,
        persist_directory="./vector_db"
    )
    
    return vectorstore

# 创建RAG链
def create_rag_chain(vectorstore):
    """创建RAG链"""
    # 初始化LLM
    llm = OpenAI(temperature=0.7)
    
    # 创建检索QA链
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=vectorstore.as_retriever(
            search_kwargs={"k": 5}
        ),
        return_source_documents=True
    )
    
    return qa_chain

# 执行查询
def run_query(qa_chain, query):
    """执行查询"""
    result = qa_chain.invoke(query)
    return result

# 打印结果
def print_result(result):
    """打印查询结果"""
    print("\n=== 查询结果 ===")
    print(f"问题：{result['query']}")
    print(f"回答：{result['result']}")
    
    print("\n=== 相关文档 ===")
    for i, doc in enumerate(result['source_documents']):
        print(f"\n文档 {i+1}:")
        print(f"内容：{doc.page_content[:200]}...")
        print(f"元数据：{doc.metadata}")

# 示例查询
def run_example_queries():
    """运行示例查询"""
    # 初始化向量存储
    vectorstore = init_vector_store()
    if not vectorstore:
        return
    
    # 创建RAG链
    qa_chain = create_rag_chain(vectorstore)
    
    # 示例查询
    queries = [
        "社区A的风险等级是什么？",
        "哪些区域医疗资源不足？",
        "如何改善社区B的养老服务？",
        "社区服务中心提供哪些服务？",
        "老年人紧急情况应该如何处理？"
    ]
    
    for query in queries:
        print(f"\n\n=======================================")
        print(f"查询：{query}")
        print("=======================================")
        result = run_query(qa_chain, query)
        print_result(result)

# 主函数
if __name__ == "__main__":
    print("RAG查询示例")
    print("=======================================")
    print("注意：需要设置OPENAI_API_KEY环境变量")
    print("=======================================")
    
    # 运行示例查询
    run_example_queries()
